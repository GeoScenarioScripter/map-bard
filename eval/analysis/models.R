scale_max <- c(place=15,encoding=20,motion=15,attention=15,layout=15,depth=10,polish=10)

# Crossed, complete rater panels only. ICC(2,k), absolute agreement of means.
# Interval alpha uses all ordered within-item pairs and the finite-population correction.
agreement <- function(dat) {
  stopifnot(all(table(dat$specimen,dat$rater)==1))
  y <- as.matrix(xtabs(total~specimen+rater,dat))
  n <- nrow(y); k <- ncol(y)
  stopifnot(k>=3,n>=2)
  msr <- k*var(rowMeans(y)); msc <- n*var(colMeans(y))
  err <- sweep(sweep(y,1,rowMeans(y)),2,colMeans(y))+mean(y)
  mse <- sum(err^2)/((n-1)*(k-1))
  data.frame(n=n,k=k,icc=(msr-mse)/(msr+(msc-mse)/n),
             alpha=1-mean(apply(y,1,var))/var(as.numeric(y)))
}

prepare <- function(d) {
  d$condition <- factor(d$condition)
  d$task <- factor(d$task)
  if ("model" %in% names(d)) {
    m <- as.integer(substring(d$model,2))
    d$series <- factor((m+1)%/%2)
    if(nlevels(d$series)>1) contrasts(d$series) <- contr.sum(nlevels(d$series))
    d$tier <- factor(ifelse(m%%2,"flagship","efficient"),levels=c("flagship","efficient"))
  } else {
    d$sequence <- factor(d$sequence)
    d$period <- factor(d$period)
  }
  d
}

# Standardize contrasts equally over the two model tiers on the link scale.
contrast_matrix <- function(dat,fixed) {
  arms <- levels(dat$condition)
  reader <- "participant" %in% names(dat)
  X <- function(arm,tier=NULL) {
    d <- dat[1,,drop=FALSE]
    d$condition[] <- arm
    if(!is.null(tier)) d$tier[] <- tier
    model.matrix(as.formula(paste("~",fixed)),d)[1,]
  }
  delta <- function(a,b) {
    if(reader || fixed=="condition") return(X(a)-X(b))
    (X(a,"flagship")-X(b,"flagship")+X(a,"efficient")-X(b,"efficient"))/2
  }
  pairs <- if(reader) list(c("R3","R1"),c("R3","R2")) else
    if("C2.5" %in% arms) list(c("C3","C2.5"),c("C2.5","C2")) else
    list(c("C3","C1"),c("C3","C2"),c("C4","C1"),c("C4","C2"),c("C4","C3"))
  L <- do.call(rbind,lapply(pairs,function(p) delta(p[1],p[2])))
  rownames(L) <- vapply(pairs,paste,character(1),collapse="-")
  if(!reader && fixed!="condition" && !"C2.5" %in% arms) {
    gap <- function(a) X(a,"flagship")-X(a,"efficient")
    L <- rbind(L,gap41=gap("C4")-gap("C1"),gap42=gap("C4")-gap("C2"),
               efficient4_flagship1=X("C4","efficient")-X("C1","flagship"))
  }
  L
}

estimate <- function(d,endpoint,kind,population,B=0) {
  d <- prepare(d)
  reader <- "participant" %in% names(d)
  expert <- "specimen" %in% names(d)
  fixed <- if(reader) "condition + period + sequence" else if(length(unique(d$tier))==1) "condition" else
    if(nlevels(d$series)>1) "condition * tier + series" else "condition * tier"
  random <- if(reader) "(1|task) + (1|participant)" else
    if(expert) "(1|task) + (1|rater) + (1|specimen)" else "(1|task)"
  L <- contrast_matrix(d,fixed)
  d$y <- d[[endpoint]]
  outcome <- "y"
  if(kind=="beta") {
    d$trials <- d[[paste0(endpoint,"N")]]
    outcome <- "cbind(y,trials-y)"
  }
  if(kind=="ordinal") {
    d$y <- ordered(pmin(4,floor(5*d$y/c(total=100,scale_max)[[endpoint]])))
    L <- L[,colnames(L)!="(Intercept)",drop=FALSE]
  }
  formula <- as.formula(paste(outcome,"~",fixed,"+",random))
  if(endpoint=="occlusions") formula <- update(formula,.~.+offset(log(states)))
  fit_once <- function(x) {
    r2 <- c(NA,NA)
    if(kind=="ordinal") {
      m <- ordinal::clmm(formula,data=x,Hess=TRUE)
      b <- m$beta
      V <- tryCatch(vcov(m)[names(b),names(b)],error=function(e){
        warning(conditionMessage(e))
        matrix(NA_real_,length(b),length(b))
      })
      ok <- m$optRes$convergence==0 && all(is.finite(V))
    } else if(kind=="gaussian") {
      m <- lme4::lmer(formula,x)
      b <- lme4::fixef(m)
      V <- as.matrix(vcov(m))
      ok <- is.null(m@optinfo$conv$lme4$messages) && !lme4::isSingular(m)
    } else {
      family <- switch(kind,logit=binomial(),beta=glmmTMB::betabinomial(),count=glmmTMB::nbinom2())
      m <- glmmTMB::glmmTMB(formula,data=x,family=family)
      b <- glmmTMB::fixef(m)$cond
      V <- vcov(m)$cond
      ok <- isTRUE(m$sdr$pdHess) && m$fit$convergence==0
      vf <- var(predict(m,type="link",re.form=NA))
      vr <- sum(vapply(glmmTMB::VarCorr(m)$cond,function(v)v[1,1],numeric(1)))
      mu <- predict(m,type="response",re.form=NA)
      # Observation-level variance on the latent scale, delta approximation.
      ve <- switch(kind,count=mean(1/mu+1/sigma(m)),
                   logit=mean(1/(mu*(1-mu))),
                   beta=mean((1+(x$trials-1)/(sigma(m)+1))/(x$trials*mu*(1-mu))))
      r2 <- c(vf,vf+vr)/(vf+vr+ve)
    }
    stopifnot(setequal(names(b),colnames(L)))
    M <- L[,names(b),drop=FALSE]
    list(est=drop(M%*%b),se=sqrt(diag(M%*%V%*%t(M))),ok=isTRUE(ok),r2=r2)
  }
  f <- fit_once(d)
  ci <- matrix(NA_real_,nrow(L),2)
  complete <- 0L
  if(B>0) {
    # Keep all arms and all repeated observations together when resampling a cluster.
    id <- if(reader) "participant" else "task"
    groups <- split(d,d[[id]])
    draws <- replicate(B,tryCatch({
      indices <- sample.int(length(groups),replace=TRUE)
      x <- do.call(rbind,lapply(seq_along(indices),function(i){
        group <- groups[[indices[i]]]
        group[[id]] <- i
        if(expert)group$specimen <- paste(i,group$specimen)
        group
      }))
      # rbind.data.frame drops the custom sum contrasts on the family factor.
      fit <- fit_once(prepare(x))
      if(fit$ok) fit$est else rep(NA_real_,nrow(L))
    },error=function(e) {
      warning(conditionMessage(e))
      rep(NA_real_,nrow(L))
    }))
    complete <- sum(colSums(!is.finite(draws))==0)
    if(complete>=.95*B) ci <- t(apply(draws,1,quantile,probs=c(.025,.975),na.rm=TRUE))
  }
  tr <- if(kind=="gaussian") identity else exp
  # Hedges correction using independent cluster count and overall response SD.
  k <- if(reader) length(unique(d$participant)) else nlevels(d$task)
  data.frame(population,endpoint,kind,n=nrow(d),contrast=rownames(L),
    effect=tr(f$est),low=tr(ci[,1]),high=tr(ci[,2]),
    g=if(kind=="gaussian")f$est/sd(d$y)*(1-3/(4*(k-1)-1)) else NA_real_,
    p=2*pnorm(-abs(f$est/f$se)),r2_marginal=f$r2[1],r2_conditional=f$r2[2],
    converged=f$ok,bootstrap_ok=complete,bootstrap_attempts=B,row.names=NULL)
}
