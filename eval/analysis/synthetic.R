# Synthetic test fixtures. The analysis entry point never accepts these for inference.
simulate_study <- function() {
  set.seed(713)
  sample_cells <- function(arms, models) expand.grid(condition=arms, task=paste0("T",1:9),
    model=paste0("M",models), repeatId=1:3, stringsAsFactors=FALSE)
  runs <- rbind(sample_cells(paste0("C",1:4),1:6), sample_cells("C2.5",1:2))
  n <- nrow(runs)
  runs$phase <- "synthetic"
  q <- (as.numeric(substring(runs$condition,2))-2) * 0.3 +
    rnorm(9,0,0.45)[as.integer(factor(runs$task))] + rnorm(n,0,0.35)
  runs$build <- rbinom(n,1,plogis(1+q))
  for (field in c("her","eor","traps","qrs")) {
    runs[[paste0(field,"N")]] <- 8
    runs[[field]] <- rbinom(n,8,plogis(if(field %in% c("her","eor")) -q else q))
  }
  runs$states <- 60L
  runs$occlusions <- rbinom(n,60L,plogis(-1-q))
  for (field in c("unbound","contradicted","repairs"))
    runs[[field]] <- rnbinom(n,mu=exp(1-q),size=1.8)
  runs$tokens <- sample(2000:20000,n)
  runs$usd <- runif(n,0.1,5)
  runs$usd[runs$model %in% c("M5","M6")] <- 0
  repairs <- cbind(runs[c("condition","task","model","repeatId","phase")],
                   code="SYNTHETIC",first=rpois(n,5),last=rpois(n,3))
  drift <- subset(runs,repeatId==1 & model=="M1" & condition!="C2.5")
  drift$blocked <- rbinom(36,1,0.5)
  drift$fresh <- rbinom(36,1,0.6)
  sel <- which(runs$condition!="C2.5" & runs$repeatId==2)
  expert <- runs[rep(sel,3),c("condition","task","model","repeatId","phase")]
  expert$specimen <- rep(sel,3)
  expert$rater <- rep(1:3,each=216)
  z <- rep(q[sel],3) + rep(c(-.3,0,.3),each=216)
  for (field in names(scale_max))
    expert[[field]] <- rbinom(648,scale_max[[field]],plogis(z))
  expert$total <- rowSums(expert[names(scale_max)])
  expert$bang <- NA
  expert$bang[rep(seq_len(216)<=22,3)] <- sample(-1:1,66,TRUE)
  calibration <- subset(expert,specimen %in% sel[1:9])
  reader <- expand.grid(participant=1:72,period=1:3)
  reader$sequence <- (reader$participant-1) %% 18 + 1L
  reader$variant <- ((reader$participant-1) %/% 18) %% 2
  perms <- rbind(c(1,2,3),c(2,3,1),c(3,1,2),c(1,3,2),c(2,1,3),c(3,2,1))
  shift <- (reader$sequence-1L) %/% 6L
  perm_idx <- (reader$sequence-1L) %% 6L + 1L
  reader$task <- c("T1","T2","T8")[1L + (shift + reader$period - 1L) %% 3L]
  reader$condition <- paste0("R",perms[cbind(perm_idx,reader$period)])
  g <- (reader$condition=="R3")*0.7+rnorm(72)[reader$participant]+
    rnorm(3,0,0.5)[as.integer(factor(reader$task))]
  reader$verification <- rbinom(216,1,plogis(g))
  reader$detection <- rbinom(216,1,plogis(g))
  reader$supported <- rbinom(216,100,plogis(g*.5))
  reader$unsupported <- rbinom(216,100,plogis(-g*.3))
  reader$eci <- reader$supported-reader$unsupported
  list(runs=runs,repairs=repairs,drift=drift,expert=expert,calibration=calibration,reader=reader)
}

# Sensitivity screen under paired differences. No observed outcomes or effect sizes.
power_check <- function(B=5000L) {
  set.seed(5514)
  grid <- expand.grid(unit=c("task","reader"),standardized_shift=c(0,.25,.5,.8,1.2),family=c(6,454))
  grid$n <- ifelse(grid$unit=="task",6,60)
  grid$power <- mapply(function(n,delta,family){
    d <- matrix(rnorm(n*B,delta),n)
    t <- colMeans(d)*sqrt(n)/apply(d,2,sd)
    mean(abs(t)>qt(1-.05/(2*family),n-1))
  },grid$n,grid$standardized_shift,grid$family)
  grid$mcse <- sqrt(grid$power*(1-grid$power)/B)
  stopifnot(all(grid$power[grid$standardized_shift==0]<.02),
            grid$power[grid$standardized_shift==.8 & grid$n==60 & grid$family==6]>.95)
  grid
}
