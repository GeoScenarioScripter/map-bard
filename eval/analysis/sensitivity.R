# Planning only. Independent, normally distributed paired task differences.
# This deliberately ignores models, runs and raters as additional sample units.
source("eval/analysis/design.R")
current <- length(task_split()$unseen)
sizes <- sort(unique(c(current,8L,12L,16L,20L,24L,32L)))
grid <- expand.grid(tasks=sizes,shift_sd=c(0,.5,.8,1.2),family=c(3L,4L))
grid$alpha <- .05/grid$family
df <- grid$tasks-1
cutoff <- qt(1-grid$alpha/2,df)
ncp <- grid$shift_sd*sqrt(grid$tasks)
grid$power <- pt(-cutoff,df,ncp)+pt(cutoff,df,ncp,lower.tail=FALSE)

# Count authoring and revision cells only, with other design dimensions unchanged.
grid$extra_runs <- (grid$tasks-current)*126L
grid$extra_revisions <- (grid$tasks-current)*42L
grid$extra_specimens <- (grid$tasks-current)*40L
null <- grid$shift_sd==0
stopifnot(all(abs(grid$power[null]-grid$alpha[null])<1e-9),
          all(grid$power>=0 & grid$power<=1),
          all(vapply(split(grid[!null,],grid[!null,c("shift_sd","family")]),
                     function(g)all(diff(g$power)>0),logical(1))))
write.csv(grid,row.names=FALSE)
