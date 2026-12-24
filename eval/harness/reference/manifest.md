# mapbard.json

Shapes only. Write strict JSON with quoted keys and strings.
`?` marks optional fields, `|` alternatives, `n` a number, `bool` a boolean.
Bare fields are strings. IDs are nonempty strings. Paths are project-relative.

```text
{formatVersion:"0.3.0",id,title,intent,basemap:{provider:"none"},
 resources:{data:[Data],media:[Media],models?:[Model]},
 theme?:{preset:editorial-light|night|atlas|newsroom},
 layout?:sidecar|overlay-cards|full-bleed|split|chapter}
Data {id,kind:geojson|csv,path,crs:"EPSG:4326",featureId:Key,
 attributes:[Attribute],attribution:Credit,observationLabel?}
Key {method:geojson-id,scope:source} | {method:property,property,scope:source}
Attribute {name,observedType:number|string|boolean|date,
 inferredLevel:Level,role:identifier|category|quantity,level:Level,
 unit:string|null,label?,override?:{rationale},
 denominator?:{sourceId,attribute,unit}}
Level nominal|ordinal|interval|ratio
Credit {label,url?,creator?,license?,qualification?}
Media {id,kind:image|video,location:{type:local,path},attribution:Credit}
Model {id,kind:glb,path,attribution:{label,url,license:"CC0-1.0"}}
```

Key selects a unique GeoJSON ID or property. Attribute names match
source properties. Encoded quantities need units.
