# Lightweight offline checks for the estimator and gates. No study data.
source("eval/analysis/models.R")
source("eval/analysis/synthetic.R")
tasks <- task_split()$all
d <- simulate_study(tasks)
validate_panel(d$runs,d$expert,d$calibration)
tie <- data.frame(task="T1",model="M10",condition="C1",repeatId=c(3,1,2),coverage=0)
stopifnot(median_specimens(tie)==3,median_specimens(transform(tie,coverage=c(.5,0,1)))==1)
wrong <- d$expert
wrong$repeatId[1] <- wrong$repeatId[1]%%3+1
stopifnot(inherits(try(validate_panel(d$runs,wrong,d$calibration),silent=TRUE),"try-error"))
bad <- d$calibration
bad$task[1] <- "T6"
stopifnot(inherits(try(validate_panel(d$runs,d$expert,bad),silent=TRUE),"try-error"))
perfect <- expand.grid(specimen=1:18,rater=1:3)
perfect$total <- perfect$specimen
stopifnot(agreement(perfect)$icc==1,agreement(perfect)$alpha==1)
shift <- transform(perfect,total=total+10*rater)
stopifnot(agreement(shift)$icc<.75,agreement(shift)$alpha<.70)
stopifnot(inherits(try(agreement(shift[-1,]),silent=TRUE),"try-error"))
test <- estimate(d$expert,"total","gaussian","synthetic",3,999)
stopifnot(all(test$bootstrap_ok==3), all(is.finite(test$low)),all(test$low<=test$high),
          all(test$p>0 & test$p<=1),all(test$r2_conditional>=test$r2_marginal),
          all(test$withheld==""))
test <- estimate(subset(d$drift,condition!="C2.5"),"fresh","logit","synthetic")
stopifnot(nrow(test)==8)
separated <- try(estimate(subset(d$drift,condition!="C2.5"),"blocked","logit","synthetic"),silent=TRUE)
stopifnot(inherits(separated,"try-error"),grepl("separated",separated))
sizes <- setNames(rep(8,length(tasks)),tasks)
x <- endpoints(d$runs,sizes)
stopifnot(all(x$coverage[x$build==0]==0),all(x$e2e_pass[x$build==0]==0),
          nrow(x)==126L*length(tasks),nrow(d$drift)==42L*length(tasks))
bad <- d$runs
bad$states[bad$build==1] <- 61L
stopifnot(inherits(try(endpoints(bad,sizes),silent=TRUE),"try-error"))
bad <- d$runs
bad$desktopOcclusions[bad$build==1] <- 31L
stopifnot(inherits(try(endpoints(bad,sizes),silent=TRUE),"try-error"))
z <- wild_t(-3:2,6^6)
stopifnot(length(z$t)==46656,wild_p(0,z)==1,wild_p(0,z,5,"lower")<.05,
          is.na(wild_p(0,wild_t(rep(1,6),99))))
plan <- families()
rows <- plan[c("population","endpoint","kind","contrast")]
rows <- rbind(rows,transform(tail(rows,2),endpoint="unsupported"),
              transform(rows[1,],population="all primary"))
rows$p <- .001
rows$p_above_minus5 <- .004
rows$p_below_plus5 <- .002
rows$effect <- .2
rows$effect[rows$population=="reader"] <- 2
rows$converged <- TRUE
rows$bootstrap_attempts <- rows$bootstrap_ok <- 100
rows$converged[1] <- FALSE
rows$bootstrap_ok[2] <- 94
fit <- inference(rows)
stopifnot(all(table(fit$primary$family)==c(4,4,3,6)),
          sum(is.na(fit$primary$holm))==2,
          all(na.omit(fit$primary$holm[fit$primary$family=="H1"])==.004),
          fit$primary$p[fit$primary$direction=="equivalent"]==.004,
          all(fit$bound$joint_pass),nrow(fit$concordance)==1)
rows$p[rows$endpoint=="eci"] <- .1
stopifnot(!any(inference(rows)$bound$joint_pass))
print(power_check(k=length(task_split()$unseen)))

if("--eor-stress" %in% commandArgs(TRUE)) {
  unseen <- task_split()$unseen
  sample_runs <- subset(d$runs,task %in% unseen & condition!="C2.5" & eorN>0)
  set.seed(911)
  stress <- estimate(sample_runs,"eor","beta","unseen primary",B=50L,W=46656L)
  print(stress[1,c("n","converged","bootstrap_ok","bootstrap_attempts","dispersion","withheld")])
  stopifnot(all(stress$converged),all(stress$bootstrap_ok>=.95*stress$bootstrap_attempts),
            all(is.finite(stress$p)),all(stress$withheld==""))
}
