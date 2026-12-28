# Score a calibration panel before distributing the main pack.
source("eval/analysis/models.R")
panel <- read.csv(commandArgs(TRUE)[1])
stopifnot("phase" %in% names(panel),all(panel$phase=="calibration"))
result <- agreement(panel)
print(result)
stopifnot(result$n==18,result$icc>=.75,result$alpha>=.70)
