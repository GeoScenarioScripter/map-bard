# Run from the repository root with the statistics image. See README.md for input contracts.
source("eval/analysis/models.R")
source("eval/analysis/synthetic.R")
args <- commandArgs(TRUE)
stopifnot(length(args)==2)
test <- identical(args[1],"--synthetic")
out <- args[2]
stopifnot(!file.exists(out), dir.create(out,recursive=TRUE))
path <- function(file) file.path(out,file)
prefix <- if(test) "SYNTHETIC-" else ""
write <- function(data,name,table=FALSE) {
  base <- path(paste0(prefix,name))
  write.csv(data,paste0(base,".csv"),row.names=FALSE,na="")
  if(table){
    fmt <- data
    for(j in seq_along(fmt)) if(is.numeric(fmt[[j]])) fmt[[j]] <- ifelse(is.na(fmt[[j]]),NA,formatC(fmt[[j]],digits=4,format="fg"))
    rows <- rbind(names(fmt),as.matrix(fmt))
    rows[is.na(rows)] <- "--"
    rows[] <- gsub("\\\\","\\\\textbackslash{}",rows)
    rows[] <- gsub("([_%&$#{}])","\\\\\\1",rows)
    rows[] <- gsub("~","\\\\textasciitilde{}",rows,fixed=TRUE)
    rows[] <- gsub("\\^","\\\\textasciicircum{}",rows)
    writeLines(c(paste0("\\begin{tabular}{",strrep("l",ncol(rows)),"}"),
                 paste(apply(rows,1,paste,collapse=" & "),"\\\\"),
                 "\\end{tabular}"),paste0(base,".tex"))
  }
}
figure <- function(id,title,draw) {
  pdf(path(paste0(prefix,"figure-",id,".pdf")),width=11,height=7,useDingbats=FALSE)
  on.exit(dev.off())
  par(oma=c(1,1,3,1),mar=c(5,4,2,1),las=1)
  force(draw)
  mtext(paste0(prefix,title),outer=TRUE,font=2,cex=1.1)
}
read <- function(name) read.csv(file.path(args[1],paste0(name,".csv")),stringsAsFactors=FALSE)
if(test) {
  d <- simulate_study()
  write(power_check(),"power")
} else {
  d <- lapply(setNames(nm=c("runs","drift","expert","calibration","reader","repairs")),read)
  stopifnot(all(d$runs$phase=="confirmatory"), all(d$repairs$phase=="confirmatory"),
            all(d$drift$phase=="confirmatory"),all(d$expert$phase=="confirmatory"),
            all(d$calibration$phase=="calibration"),all(d$reader$phase=="confirmatory"),
            all(d$runs$protocol=="eval-protocol-v1"), "protocol" %in% names(d$runs),
            all(vapply(d,function(x) "phase" %in% names(x),logical(1))))
  timing <- read("hardware")
  stopifnot(nrow(timing)>0,all(c("device","hz","blank","p99","coreGzip") %in% names(timing)))
  timing$net <- timing$p99-timing$blank
  write(timing,"table-3-hardware",TRUE)
}

runs <- d$runs; expert <- d$expert; drift <- d$drift; reader <- d$reader
required <- function(x,cols) stopifnot(nrow(x)>0,all(cols %in% names(x)))
run_fields <- c("task","model","condition","repeatId")
required(runs,c(run_fields,"build","tokens","usd","her","eor","traps","qrs","states","occlusions","unbound","contradicted","repairs"))
observed <- subset(runs,!is.na(occlusions))
stopifnot(all(observed$states>0 & observed$occlusions>=0 & observed$occlusions<=observed$states))
required(d$repairs,c(run_fields,"code","first","last"))
required(drift,c(run_fields,"fresh","blocked"))
required(expert,c(run_fields,"rater","specimen","bang","total",names(scale_max)))
required(reader,c("participant","task","condition","sequence","variant","period","verification","detection","supported","unsupported","eci"))
stopifnot(all(reader$variant %in% 0:1),all(reader$supported>=0 & reader$supported<=100),
          all(reader$unsupported>=0 & reader$unsupported<=100),
          nrow(unique(reader[c("participant","sequence","variant")]))==length(unique(reader$participant)),
          length(unique(reader$variant))==2,diff(range(table(reader$sequence,reader$variant)))==0)
stopifnot(all(expert$total==rowSums(expert[names(scale_max)])),
          setequal(reader$condition,c("R1","R2","R3")),
          setequal(reader$task,c("T1","T2","T8")),setequal(reader$period,1:3))
primary <- subset(runs,condition!="C2.5")
key <- function(x) with(x,paste(task,model,condition,repeatId))
stopifnot(!anyDuplicated(key(runs)),nrow(runs)==702,nrow(primary)==648,
          setequal(runs$task,paste0("T",1:9)),setequal(runs$model,paste0("M",1:6)),
          setequal(primary$condition,paste0("C",1:4)),all(runs$repeatId %in% 1:3),
          all(subset(runs,condition=="C2.5")$model %in% c("M1","M2")),
          all(runs$tokens>0,na.rm=TRUE),all(runs$usd>=0,na.rm=TRUE),all(runs$build %in% 0:1),
          all(key(expert) %in% key(primary)),length(unique(key(expert)))==216,
          all(key(d$repairs) %in% key(runs)),all(d$repairs$first>=0 & d$repairs$last>=0),
          nrow(drift)==36,!anyDuplicated(key(drift)),all(key(drift) %in% key(primary)),
          all(drift$model=="M1" & drift$repeatId==1), all(drift$blocked %in% c(0,1,NA)),
          all(drift$fresh %in% c(0,1,NA)),length(unique(reader$participant))>=72,
          all(table(reader$participant,reader$condition)==1),
          all(table(reader$participant,reader$task)==1),all(table(reader$participant,reader$period)==1),
          all(reader$eci==reader$supported-reader$unsupported),all(reader$detection %in% 0:1),
          all(reader$verification %in% 0:1),length(unique(reader$sequence))==18,
          diff(range(table(reader$sequence)))==0,
          diff(range(table(reader$task,reader$condition,reader$period)))==0)
missing_revision <- is.na(drift$blocked) | is.na(drift$fresh)
if(any(missing_revision)){
  stopifnot("reason" %in% names(drift),all(nzchar(trimws(drift$reason[missing_revision]),keepNA=TRUE)))
  write(drift[missing_revision,],"unobserved-revisions")
}
for (field in c("her","eor","traps","qrs")) {
  n <- runs[[paste0(field,"N")]]
  stopifnot(length(n)==702,all(n>=0),all(runs[[field]]>=0 & runs[[field]]<=n))
}
reliability <- rbind(
  cbind(panel="calibration",agreement(d$calibration)),
  cbind(panel="full",agreement(expert))
)
write(reliability,"agreement")
subscale_rel <- do.call(rbind,lapply(names(scale_max),function(f)
  rbind(cbind(panel="calibration",agreement(d$calibration,f)),
        cbind(panel="full",agreement(expert,f)))))
write(subscale_rel,"agreement-subscales")
stopifnot(all(reliability$n==c(9,216)))
if(!test) stopifnot(all(reliability$icc>=.75),all(reliability$alpha>=.70))
probes <- subset(expert,!is.na(bang))
stopifnot(all(table(probes$rater)==22), all(probes$bang %in% -1:1))
probes$arm <- ifelse(probes$condition=="C1","imperative","declarative")
write(aggregate(bang~arm+rater,probes,mean),"bang")

# Table 3 uses the retained 0.6.0 report only. Do not collapse malformed diagnostics.
obs <- jsonlite::fromJSON("eval/validator-bench/observations.json",simplifyVector=FALSE)
cases <- Filter(function(r)!is.null(r$code),obs$cases)
codes <- vapply(cases,function(r)r$code,character(1))
stopifnot(length(cases)==120,length(unique(codes))==44,length(obs$malformed)==3,
          obs$summary$tp==120,obs$schemaValid$tp==118,obs$originalStatic$tp==108)
rule <- function(code){
  positive <- vapply(cases,function(r)any(vapply(r$mutant,function(x)x$code==code,logical(1))),logical(1))
  tp <- sum(positive & codes==code)
  fp <- sum(positive & codes!=code)
  fn <- sum(!positive & codes==code)
  data.frame(code,tp,fp,fn,precision=tp/(tp+fp),recall=tp/(tp+fn),f1=2*tp/(2*tp+fp+fn))
}
rules <- do.call(rbind,lapply(sort(unique(codes)),rule))
stopifnot(sum(rules$tp)==120,sum(rules$fp)==5)
write(rules,"table-3",TRUE)
write(do.call(rbind,lapply(c("originalStatic","summary","schemaValid"),function(type)
  data.frame(labels=type,as.data.frame(obs[[type]])))),"table-3-audit",TRUE)
write(data.frame(id=vapply(obs$malformed,function(x)x$id,character(1))),"malformed")
write(aggregate(cbind(verification,detection,eci,supported,unsupported)~condition,reader,mean),"table-4",TRUE)

arm_colors <- c(C1="#215672",C2="#6EA6A5",C2.5="#8E7DBE",C3="#EAC563",C4="#BD6A40")
colors <- unname(arm_colors)
held <- function(x) subset(x,!task %in% paste0("T",1:3))
figure(3,"Rates and projected collisions, T4-T9 (C1-C4 all models)",{
  par(mfrow=c(2,2))
  h <- held(primary)
  arms <- c("C1","C2","C3","C4")
  for(field in c("her","eor","traps","occlusions")){
    values <- tapply(h[[field]],factor(h$condition,levels=arms),sum,na.rm=TRUE)
    den <- if(field=="occlusions") tapply(h$states,factor(h$condition,levels=arms),sum,na.rm=TRUE) else tapply(h[[paste0(field,"N")]],factor(h$condition,levels=arms),sum)
    barplot(values/den,col=arm_colors[arms],main=field,ylab=if(field=="occlusions")"Affected states / states" else "Proportion")
  }
})
figure(4,"Blind rating distributions, T4-T9",{
  par(mfrow=c(2,4))
  arms <- c("C1","C2","C3","C4")
  he <- held(expert)
  he$condition <- factor(he$condition,levels=arms)
  for(field in c("total",names(scale_max)))boxplot(he[[field]]~he$condition,
    col=arm_colors[arms],main=field,ylim=c(0,c(total=100,scale_max)[[field]]))
})
changes <- aggregate(cbind(first,last)~condition+code,held(d$repairs),sum)
write(changes,"repair")
figure(5,"Diagnostic counts by condition, first and last checks",{
  for(arm in unique(changes$condition)){
    x <- subset(changes,condition==arm)
    par(mar=c(4,18,3,1))
    barplot(t(as.matrix(x[c("first","last")])),names.arg=x$code,beside=TRUE,horiz=TRUE,
            legend.text=c("First","Last"),main=arm,cex.names=.55,col=colors[1:2])
  }
})
cost <- merge(expert,primary[c("task","condition","model","repeatId","tokens","usd")])
cost$tier <- prepare(cost)$tier
cost$series <- prepare(cost)$series
efficient <- function(x,y) vapply(seq_along(x),function(i)
  !any(x<=x[i] & y>=y[i] & (x<x[i]|y>y[i])),logical(1))
figure(6,"Mean rubric points and cost, T4-T9",{
  par(mfrow=c(1,2))
  for (field in c("tokens","usd")){
    sample <- if(field=="usd") subset(held(cost),!is.na(usd) & usd>0) else subset(held(cost),!is.na(tokens))
    if(!nrow(sample)) {
      plot.new(); title("No billed observations")
      next
    }
    front <- merge(
      aggregate(total~condition+tier,sample,mean,na.rm=TRUE),
      aggregate(cbind(tokens,usd)~condition+tier,sample,mean,na.rm=TRUE)
    )
    series <- aggregate(series~condition+tier,sample,function(x)paste(sort(unique(x)),collapse="+"))
    front <- merge(front,series)
    x <- front[[field]]; y <- front$total
    keep <- efficient(x,y)
    front$pareto <- keep
    if(field=="usd") front$points_per_dollar <- y/x else front$points_per_10k <- 10000*y/x
    write(front,paste0("pareto-",field))
    plot(x,y,xlab=field,ylab="Points",pch=19,col=ifelse(keep,colors[1],colors[4]))
    lines(x[keep][order(x[keep])],y[keep][order(x[keep])],col=colors[1])
    text(x,y,paste(front$condition,substr(front$tier,1,1)),pos=3,cex=.7)
  }
})
figure(7,"Upstream revision checks",{
  par(mfrow=c(2,1))
  for (field in c("blocked","fresh")) {
    mat <- matrix(-1,4,9,dimnames=list(paste0("C",1:4),paste0("T",1:9)))
    mat[cbind(as.character(drift$condition),as.character(drift$task))] <- ifelse(is.na(drift[[field]]),-1,drift[[field]])
    image(1:9,1:4,t(mat),col=c("#cccccc",colors[c(4,1)]),zlim=c(-1,1),axes=FALSE,xlab="",ylab="",main=paste(field,"(blue = yes, grey = unavailable)"))
    axis(1,1:9,colnames(mat)); axis(2,1:4,rownames(mat))
  }
})
figure(8,"Reader verification, discrepancy detection and calibration",{
  par(mfrow=c(1,3))
  for(field in c("verification","detection","eci"))
    barplot(tapply(reader[[field]],reader$condition,mean),col=colors[1:3],main=field,
            ylim=if(field=="eci") c(-100,100) else c(0,1))
})

set.seed(911)
B <- if(test) 0L else 999L
fits <- list()
model <- function(x,field,kind,population) {
  planned <- unique(x[intersect(c("condition","model"),names(x))])
  x <- x[!is.na(x[[field]]),,drop=FALSE]
  if(kind=="beta")x <- x[x[[paste0(field,"N")]]>0,,drop=FALSE]
  message(population," ",field," ",kind)
  fits[[length(fits)+1]] <<- tryCatch({
    stopifnot(nrow(unique(x[names(planned)]))==nrow(planned))
    estimate(x,field,kind,population,B)
  },
    error=function(e) {
      warning(conditionMessage(e))
      names_c <- if(population=="reader") c("R3-R1","R3-R2") else
        if(grepl("matched",population)) c("C3-C2.5","C2.5-C2") else
        if(population=="revision") c("C3-C1","C3-C2","C4-C1","C4-C2","C4-C3") else
        c("C3-C1","C3-C2","C4-C1","C4-C2","C4-C3","gap41","gap42","efficient4_flagship1")
      data.frame(population,endpoint=field,kind,n=nrow(x),contrast=names_c,
                 effect=NA,low=NA,high=NA,g=NA,p=NA,r2_marginal=NA,r2_conditional=NA,
                 converged=FALSE,bootstrap_ok=0,bootstrap_attempts=B)
    })
}
for(pop in c("held","all")){
  subsetter <- if(pop=="held") held else identity
  for (arm in c("primary","matched")){
    x <- subsetter(if(arm=="primary") primary else subset(runs,model %in% c("M1","M2")))
    for(field in c("her","eor","qrs","traps","build","occlusions","unbound","contradicted","repairs"))
      model(x,field,if(field=="build")"logit" else if(field %in% c("her","eor","qrs","traps","occlusions"))"beta" else "count",paste(pop,arm))
  }
  for(field in c("total",names(scale_max))) for(kind in c("gaussian","ordinal"))
    model(subsetter(expert),field,kind,paste(pop,"expert"))
}
for(field in c("verification","detection","eci","unsupported"))
  model(reader,field,if(field %in% c("eci","unsupported"))"gaussian" else "logit","reader")
for(field in c("blocked","fresh"))
  model(drift,field,"logit","revision")
results <- do.call(rbind,fits)
stopifnot(nrow(results)==454)
results$p[!results$converged | results$bootstrap_ok<.95*B] <- NA
results$holm <- p.adjust(results$p,"holm",n=nrow(results))
write(results,"contrasts")
fit_diag <- unique(results[c("population","endpoint","kind","n","converged","bootstrap_ok","bootstrap_attempts")])
write(fit_diag,"fit-diagnostics")
writeLines(capture.output(sessionInfo()),path("session.txt"))
if(test) stopifnot(nrow(results)==454,all(tapply(results$converged,results$kind,any)),
                   all(is.na(results$p[!results$converged])))
if(!test) stopifnot(nrow(results)==454,all(is.na(results$p[!results$converged | results$bootstrap_ok<.95*B])))
