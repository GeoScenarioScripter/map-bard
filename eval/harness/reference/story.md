# story.json

```text
{formatVersion:"0.3.0",scenes:[Scene],sharedScales:[Scale]}
Scene {id,title,narration,camera:{center:[lon,lat],zoom:n,pitch?:n,bearing?:n},
 layers:[Layer],annotations:[Note],media?:[{assetId,caption?}],
 comparison?:Comparison,chart?:Chart,chapter?:{title},
 motion?:{camera:{preset:hold|orbit|push-in|fly-along|reveal-from-overview,feature?}}}
Note {id,text,at:[lon,lat],target:{kind:free}|{kind:features,sourceId,featureIds:[id]}}
Layer {id,sourceId,technique,constant?:{color?,radius?:n,opacity?:n},
 filter?:Filter,encode?:{attribute,visualVariable,...},classification?:Classes,...}
Filter {attribute,op:==|!=|<|<=|>|>=,value:string|n|bool}
Classes {method:equal-interval|quantile|natural-breaks|manual,classes:n,breaks?:[n]}
```

Use [longitude,latitude] and [] for unused annotations and sharedScales. Layer sourceId names a dataset. Set encode.visualVariable to color, size, height or width.

- point, line, fill for context. categorical uses color. choropleth uses color on normalized polygons with a denominator. Numeric color needs classification, 2–9 classes. Manual takes classes−1 increasing interior breaks.
- graduated-symbol uses size on points. column uses height on points with optional `column:{radiusMeters:n}`. extrusion uses height on normalized polygons. change uses size or height with `compare:{sourceId,labels?:bool}` naming the earlier source.
- hexbin uses point `aggregate:{cellKm:n,op:count|sum|mean,attribute?}` and classification. Omit attribute only for count.
- arc uses two-vertex lines, optional width. trip uses lines with `trip:{timeProperty,trailHours:n}` and UTC times per vertex.
- flow-particles uses lines and `particles:{path:["sourceId/featureId"],density:{sourceId,attribute,reaches:nearest-gauge|upstream-gauge|downstream-gauge}}` with point observations. model uses points and `model:{assetId,headingDegrees?:n}`.

```text
Scale {id,title?,visualVariable,members:[{sceneId,layerId,sourceId,observationLabel}],...}
Comparison {mode:swipe|synced|small-multiples,panels:[{id,layerId}],initialFraction?:n}
Chart {kind:bar|slope|sparkline,layerIds:[id],featureIds:[id],labelAttribute,orderLabel?}
```

Scale needs 2+ members. Color adds method, classes, palette:[hex] and manual breaks. Size, height, width allow maxRadius (default 16), maxHeightMeters, maxWidth (default 8) respectively in scale or encode. Use chapter only with chapter layout.

Views use static unfiltered graduated-symbol layers at pitch 0 in one scene. Multiple series need one shared size scale, distinct sources and observationLabels, identical feature IDs, identifier values, coordinates and ratio measure. Use one identifier attribute per source. Match member and source observationLabel. Panels follow layerIds. Two panels except small-multiples (2–4). Swipe requires initialFraction (0–1). Other modes omit it, callouts and anchors. Slope takes two layers, sparkline 3+ and orderLabel. Chart may replace labelAttribute with `labels:{featureId:string,...}`.
