# Planned slots are defined independently of the fits. Missing estimates retain their slots.
families <- function() {
  slot <- function(family,population,endpoint,contrast,direction,kind="beta")
    data.frame(family,population,endpoint,contrast,direction,kind)
  rbind(
    slot("H1","unseen primary",rep(c("her","eor"),each=2),c("C3-C2","C4-C1"),"lower"),
    slot("H2","unseen primary","traps","C3-C2","higher"),
    slot("H2","unseen matched","traps","C3-C2.5","higher"),
    slot("H2","unseen primary",c("desktopOcclusions","phoneOcclusions"),"C4-C3","lower"),
    slot("H3","unseen expert","total",c("gap41","gap42"),"lower","gaussian"),
    slot("H3","unseen expert","total","efficient4_flagship1","equivalent","gaussian"),
    slot("H4","reader",rep(c("verification","detection","eci"),each=2),
         c("R3-R1","R3-R2"),"higher",rep(c("logit","logit","gaussian"),each=2))
  )
}

task_split <- function() {
  s <- jsonlite::fromJSON("eval/benchmarks/split.json")
  ids <- unlist(s,use.names=FALSE)
  stopifnot(setequal(s$dev,paste0("T",1:3)),setequal(s$pilotCalibrated,c("T4","T5","T7","T8")),
            length(s$unseen)==24L,setequal(s$unseen,c("T6","T9",paste0("T",10:31))),
            !anyDuplicated(ids),setequal(ids,paste0("T",seq_along(ids))))
  list(all=paste0("T",seq_along(ids)),unseen=s$unseen)
}

exposures <- c(occlusions="states",desktopOcclusions="desktopStates",phoneOcclusions="phoneStates")
trials <- function(field) if(field %in% names(exposures)) exposures[[field]] else paste0(field,"N")

# Replicate blind-pack.mjs selection independently of the private reviewer key.
# Use coverage, not quality ratings. Repeat number breaks ties, including failed builds.
median_specimens <- function(runs) {
  primary <- which(runs$condition!="C2.5")
  groups <- with(runs[primary,],paste(task,model,condition))
  stopifnot(all(table(groups)==3))
  sorted <- primary[order(groups,runs$coverage[primary],runs$repeatId[primary])]
  sorted[seq.int(2L,length(sorted),by=3L)]
}

validate_panel <- function(runs,expert,calibration) {
  fields <- c("task","model","condition","repeatId")
  key <- function(x) do.call(paste,x[fields])
  expected <- key(runs[median_specimens(runs),])
  stopifnot(setequal(key(expert),expected),
            nrow(unique(expert[c("specimen",fields)]))==length(expected),
            all(calibration$task %in% paste0("T",1:3)))
  for(panel in list(expert,calibration)) {
    for(field in names(scale_max)) {
      value <- panel[[field]]
      stopifnot(length(value)==nrow(panel),all(is.finite(value) & value>=0 &
                value<=scale_max[[field]] & value==floor(value)))
    }
    stopifnot(all(panel$total==rowSums(panel[names(scale_max)])))
  }
}

endpoints <- function(runs,oracle_sizes) {
  stopifnot(all(runs$build %in% 0:1),all(runs$coverage>=0 & runs$coverage<=1),
            all(runs$coverage[runs$build==0]==0))
  for(field in names(exposures)){
    states <- runs[[trials(field)]]
    y <- runs[[field]]
    ok <- runs$build==1
    stopifnot(length(y)==nrow(runs),length(states)==nrow(runs),
              all(is.na(y[!ok]) & is.na(states[!ok])),
              all(states[ok]>0 & states[ok]==floor(states[ok])),
              all(y[ok]>=0 & y[ok]<=states[ok] & y[ok]==floor(y[ok])))
  }
  for (field in c("her","eor","traps","qrs")) {
    n <- runs[[trials(field)]]
    y <- runs[[field]]
    stopifnot(length(n)==nrow(runs),length(y)==nrow(runs),
              all(is.finite(n) & n>=0 & n==floor(n)),all(y>=0 & y<=n & y==floor(y)),
              all(n[runs$build==0]==0))
  }
  stopifnot(all(runs$states==runs$desktopStates+runs$phoneStates,na.rm=TRUE),
            all(runs$occlusions==runs$desktopOcclusions+runs$phoneOcclusions,na.rm=TRUE))
  # Keep every attempted run, including a 0 numerator on failed publications.
  runs$coverageN <- unname(oracle_sizes[runs$task])
  seen <- runs$coverage*runs$coverageN
  stopifnot(all(runs$coverageN>0),all(abs(seen-round(seen))<1e-8),
            all(round(seen)<=runs$herN),all(runs$trapsN[runs$build==1]>0))
  runs$e2e_pass <- with(runs,as.integer(build==1 & coverage==1 & her==0 & eor==0 &
                                        qrs==qrsN & traps==trapsN & occlusions==0))
  runs$coverageRate <- runs$coverage
  runs$coverage <- round(seen)
  runs
}

# Resample the centered delete-cluster pseudovalues under the contrast null.
# Webb six-point weights avoid a two-sided p-value floor of 2/64 with six tasks.
wild_t <- function(influence,B) {
  k <- length(influence)
  if(k<6 || any(!is.finite(influence)) || sd(influence)==0) return(NULL)
  support <- c(-1,1)*rep(sqrt(c(.5,1,1.5)),each=2)
  weights <- if(k==6 && B>=6^6) as.matrix(expand.grid(rep(list(support),k))) else
    matrix(sample(support,k*B,replace=TRUE),ncol=k)
  draws <- sweep(weights,2,influence-mean(influence),"*")
  center <- rowMeans(draws)
  se <- sqrt(rowSums((draws-center)^2)/(k*(k-1)))
  # A zero simulated denominator is conservatively counted in both tails.
  list(t=center/se,se=sd(influence)/sqrt(k))
}

wild_p <- function(estimate,wild,null=0,tail="both") {
  if(is.null(wild) || !is.finite(estimate)) return(NA_real_)
  t <- (estimate-null)/wild$se
  hits <- switch(tail,both=abs(wild$t)>=abs(t),upper=wild$t>=t,lower=wild$t<=t)
  (1+sum(hits | !is.finite(wild$t)))/(length(hits)+1)
}

inference <- function(results) {
  plan <- families()
  fields <- c("population","endpoint","kind","contrast")
  stopifnot(!anyDuplicated(results[fields]),!anyDuplicated(plan[fields]))
  usable <- with(results,converged & bootstrap_ok>=.95*bootstrap_attempts)
  results[!usable,c("p","p_above_minus5","p_below_plus5")] <- NA_real_
  primary <- merge(plan,results,by=fields)
  stopifnot(nrow(primary)==nrow(plan))
  tost <- primary$direction=="equivalent"
  primary$p[tost] <- with(primary[tost,],pmax(p_above_minus5,p_below_plus5))
  primary$holm <- ave(primary$p,primary$family,FUN=function(p)p.adjust(p,"holm",n=length(p)))
  null <- ifelse(primary$kind=="gaussian",0,1)
  primary$pass <- with(primary,!is.na(holm) & holm<.05 &
                         ifelse(direction=="equivalent",abs(effect)<5,
                                ifelse(direction=="lower",effect<null,effect>null)))
  # The no-harm claim requires both one-sided tests after all six H4 gains.
  bound <- subset(results,population=="reader" & endpoint=="unsupported")
  stopifnot(setequal(bound$contrast,c("R3-R1","R3-R2")))
  bound$eligible <- all(primary$pass[primary$family=="H4"])
  bound$joint_pass <- all(bound$eligible & !is.na(bound$p_below_plus5) & bound$p_below_plus5<.05)
  reference <- subset(results,grepl("^unseen ",population) & kind!="ordinal")
  compare <- subset(results,grepl("^all ",population) | kind=="ordinal")
  compare$baseline <- sub("^all ","unseen ",compare$population)
  compare$baseline_kind <- ifelse(compare$kind=="ordinal","gaussian",compare$kind)
  compare <- merge(compare,reference[c(fields,"effect","converged")],
                   by.x=c("baseline","endpoint","baseline_kind","contrast"),by.y=fields,
                   suffixes=c("","_reference"))
  direction <- function(x,kind) sign(x-ifelse(kind=="gaussian",0,1))
  compare$concordant <- with(compare,ifelse(converged & converged_reference,
    direction(effect,kind)==direction(effect_reference,baseline_kind),NA))
  list(results=results,primary=primary,bound=bound,concordance=compare)
}
