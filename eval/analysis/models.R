source("eval/analysis/design.R")
scale_max <- c(place=15,encoding=20,motion=15,attention=15,layout=15,depth=10,polish=10)

# Crossed, complete rater panels only. ICC(2,k), absolute agreement of means.
# Interval alpha uses all ordered within-item pairs and the finite-population correction.
agreement <- function(dat, field="total") {
  stopifnot(all(table(dat$specimen,dat$rater)==1), field %in% names(dat))
  y <- as.matrix(xtabs(as.formula(paste(field,"~specimen+rater")),dat))
  n <- nrow(y); k <- ncol(y)
  stopifnot(k>=3,n>=2)
  msr <- k*var(rowMeans(y)); msc <- n*var(colMeans(y))
  err <- sweep(sweep(y,1,rowMeans(y)),2,colMeans(y))+mean(y)
  mse <- sum(err^2)/((n-1)*(k-1))
  data.frame(field=field,n=n,k=k,icc=(msr-mse)/(msr+(msc-mse)/n),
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
    if ("rater" %in% names(d)) {
      d$rater <- factor(d$rater)
      if(nlevels(d$rater)>1) contrasts(d$rater) <- contr.sum(nlevels(d$rater))
    }
  } else {
    if(nlevels(d$task)>1) contrasts(d$task) <- contr.sum(nlevels(d$task))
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

estimate <- function(d,endpoint,kind,population,B=0,W=0) {
  d <- prepare(d)
  reader <- "participant" %in% names(d)
  expert <- "specimen" %in% names(d)
  # Use fixed sum-to-zero blocks for 3-level factors (task in reader, rater in expert)
  # to prevent boundary singularity, matching ModelSeries.
  fixed <- if(reader) "condition + period + sequence + task" else
    if(length(unique(d$tier))==1) "condition" else
    if(nlevels(d$series)>1) paste0("condition * tier + series",if(expert) " + rater" else "") else
    paste0("condition * tier",if(expert) " + rater" else "")
  random <- if(reader) "(1|participant)" else
    if(expert) "(1|task) + (1|specimen)" else "(1|task)"
  L <- contrast_matrix(d,fixed)
  d$y <- d[[endpoint]]
  outcome <- "y"
  if(kind=="beta") {
    d$trials <- d[[trials(endpoint)]]
    outcome <- "cbind(y,trials-y)"
  }
  if(kind=="ordinal") {
    d$y <- ordered(pmin(4,floor(5*d$y/c(total=100,scale_max)[[endpoint]])))
    L <- L[,colnames(L)!="(Intercept)",drop=FALSE]
  }
  formula <- as.formula(paste(outcome,"~",fixed,"+",random))
  fit_once <- function(x) {
    r2 <- c(NA_real_,NA_real_)
    within_sd <- NA_real_
    reason <- character()
    dispersion <- NA_real_
    if(kind %in% c("logit","beta","count")){
      group <- if(reader) x$condition else interaction(x$condition,x$tier,drop=TRUE)
      fail <- any(tapply(x$y,group,sum)==0)
      if(kind!="count"){
        failures <- if(kind=="beta") x$trials-x$y else 1-x$y
        fail <- fail || any(tapply(failures,group,sum)==0)
      }
      if(fail) stop("separated condition or condition-by-tier cell")
    }
    if(kind=="ordinal") {
      m <- ordinal::clmm(formula,data=x,Hess=TRUE)
      b <- m$beta
      V <- tryCatch(vcov(m)[names(b),names(b)],error=function(e){
        warning(conditionMessage(e))
        matrix(NA_real_,length(b),length(b))
      })
      if(!isTRUE(m$optRes$convergence==0)) reason <- "ordinal optimizer"
    } else if(kind=="gaussian") {
      m <- lme4::lmer(formula,x)
      b <- lme4::fixef(m)
      V <- as.matrix(vcov(m))
      reason <- c(reason,m@optinfo$conv$lme4$messages)
      if(lme4::isSingular(m)) reason <- c(reason,"singular fit")
      Xmat <- lme4::getME(m,"X")
      vf <- var(as.numeric(Xmat %*% b))
      vc <- as.data.frame(lme4::VarCorr(m))
      vr <- sum(vc$vcov[vc$grp!="Residual"])
      ve <- vc$vcov[vc$grp=="Residual"]
      r2 <- c(vf,vf+vr)/(vf+vr+ve)
      within_sd <- sqrt(vr+ve)
    } else {
      family <- switch(kind,logit=binomial(),beta=glmmTMB::betabinomial(),count=glmmTMB::nbinom2())
      m <- glmmTMB::glmmTMB(formula,data=x,family=family)
      b <- glmmTMB::fixef(m)$cond
      V <- vcov(m)$cond
      if(!isTRUE(m$sdr$pdHess)) reason <- "non-positive-definite Hessian"
      if(!isTRUE(m$fit$convergence==0)) reason <- c(reason,paste("optimizer",m$fit$message))
      if(kind %in% c("beta","count")) dispersion <- sigma(m)
      # Nakagawa, Johnson & Schielzeth (2017): fixed-predictor variance on link scale,
      # theoretical pi^2/3 for logit, lognormal NB2 and delta beta-binomial.
      Xmat <- model.matrix(as.formula(paste("~",fixed)),x)
      vf <- var(as.numeric(Xmat %*% b))
      vr <- sum(vapply(glmmTMB::VarCorr(m)$cond,function(v)v[1,1],numeric(1)))
      mu <- predict(m,type="response",re.form=NA)
      ve <- switch(kind,
                   logit=(pi^2)/3,
                   count=log1p(1/mean(mu)+1/sigma(m)),
                   beta=mean((1+(x$trials-1)/(sigma(m)+1))/(x$trials*mu*(1-mu))))
      r2 <- c(vf,vf+vr)/(vf+vr+ve)
      if(!is.finite(ve)) reason <- c(reason,"invalid residual variance")
    }
    if(kind!="ordinal" && !all(is.finite(r2))) reason <- c(reason,"invalid R2")
    if(!all(is.finite(V))) reason <- c(reason,"invalid covariance")
    stopifnot(setequal(names(b),colnames(L)))
    M <- L[,names(b),drop=FALSE]
    variance <- diag(M%*%V%*%t(M))
    if(!all(is.finite(variance) & variance>0)) reason <- c(reason,"invalid contrast variance")
    list(est=drop(M%*%b),ok=!length(reason),reason=paste(reason,collapse=" | "),
         dispersion=dispersion,r2=r2,within_sd=within_sd)
  }
  f <- fit_once(d)
  ci <- matrix(NA_real_,nrow(L),2)
  complete <- 0L
  id <- if(reader) "participant" else "task"
  if(B>0 && f$ok) {
    # Keep all arms and repeated observations together when resampling a cluster.
    # Stratify reader resampling by sequence so every sequence block stays represented.
    groups <- split(d,d[[id]])
    strata <- if(reader) split(seq_along(groups),vapply(groups,function(g)as.character(g$sequence[1]),character(1))) else list(seq_along(groups))
    draws <- replicate(B,tryCatch({
      indices <- unlist(lapply(strata,function(s) s[sample.int(length(s),replace=TRUE)]),use.names=FALSE)
      x <- do.call(rbind,lapply(seq_along(indices),function(i){
        group <- groups[[indices[i]]]
        group[[id]] <- i
        if(expert)group$specimen <- paste(i,group$specimen)
        group
      }))
      fit <- fit_once(prepare(x))
      if(fit$ok) fit$est else rep(NA_real_,nrow(L))
    },error=function(e) {
      warning(conditionMessage(e))
      rep(NA_real_,nrow(L))
    }))
    complete <- sum(colSums(!is.finite(draws))==0)
    if(complete>=.95*B) ci <- t(apply(draws,1,quantile,probs=c(.025,.975),na.rm=TRUE))
  }
  p <- plus <- minus <- rep(NA_real_,nrow(L))
  withheld <- f$reason
  if(f$ok && complete<.95*B) withheld <- "insufficient successful bootstrap fits"
  if(W>0 && f$ok && complete>=.95*B) {
    groups <- unique(d[[id]])
    leave_one_out <- vapply(groups,function(group) tryCatch({
      fit <- fit_once(prepare(d[d[[id]]!=group,,drop=FALSE]))
      if(fit$ok) fit$est else rep(NA_real_,nrow(L))
    },error=function(e)rep(NA_real_,nrow(L))),numeric(nrow(L)))
    failures <- sum(colSums(!is.finite(leave_one_out))>0)
    if(failures>0) withheld <- paste("failed delete-one fits",failures)
    for(i in seq_len(nrow(L))){
      influence <- (length(groups)-1)*(f$est[i]-leave_one_out[i,])
      wild <- wild_t(influence,W)
      p[i] <- wild_p(f$est[i],wild)
      if(kind=="gaussian"){
        minus[i] <- wild_p(f$est[i],wild,-5,"upper")
        plus[i] <- wild_p(f$est[i],wild,5,"lower")
      }
    }
  }
  tr <- if(kind=="gaussian") identity else exp
  # Westfall, Kenny & Judd (2014): standardize Gaussian contrasts by within-condition SD.
  k <- if(reader) length(unique(d$participant)) else nlevels(d$task)
  denom <- f$within_sd
  data.frame(population,endpoint,kind,n=nrow(d),contrast=rownames(L),
    effect=tr(f$est),low=tr(ci[,1]),high=tr(ci[,2]),
    g=if(kind=="gaussian")f$est/denom*(1-3/(4*(k-1)-1)) else NA_real_,
    p,p_above_minus5=minus,p_below_plus5=plus,r2_marginal=f$r2[1],r2_conditional=f$r2[2],
    converged=f$ok,bootstrap_ok=complete,bootstrap_attempts=B,
    dispersion=f$dispersion,withheld=withheld,row.names=NULL)
}
