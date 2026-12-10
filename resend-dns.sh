#!/bin/bash
# Adds Resend's DNS records for giftnify.app (DKIM + sending CNAMEs). Stops if any name is already in use.
Z=giftnify.app
DKIM='p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC0KIErSlgzvPJT1qN0DsEjjuIaKVTDiLx2tR0DaDZ4s6m88hLYqTLLwXMewnIEfj5BURLF3OWnEVOcsMHBhgZuiM/5ZTxfkzYKhRSEHqB2K8YS0cENWY/mn81kk3qw6qmeKaBgvKHtLD0/CzAV6D+IcDawuq/IwmbUDWWMinftcwIDAQAB'
J=$(uapi --output=json DNS parse_zone zone=$Z)
read SERIAL CLASH <<<"$(php -r '
$d=json_decode(stream_get_contents(STDIN),true); $serial=""; $clash=[];
foreach(($d["result"]["data"]??[]) as $r){
  if(($r["type"]??"")!=="record") continue;
  $name=base64_decode($r["dname_b64"]??""); 
  if(($r["record_type"]??"")==="SOA"){ $serial=base64_decode($r["data_b64"][2]); }
  foreach(["resend._domainkey","rsend","send"] as $n){ if(strcasecmp(rtrim($name,"."),$n)===0 || strcasecmp(rtrim($name,"."),"$n.giftnify.app")===0) $clash[]=$name." ".$r["record_type"]; }
}
echo $serial," ",($clash?implode(",",$clash):"none");' <<<"$J")"
echo "serial=$SERIAL existing=$CLASH"
[ "$CLASH" = "none" ] || { echo "Stopped: these names already have records: $CLASH"; exit 1; }
[ -n "$SERIAL" ] || { echo "Stopped: no zone serial"; exit 1; }
uapi --output=json DNS mass_edit_zone zone=$Z serial=$SERIAL \
  add="{\"dname\":\"resend._domainkey\",\"ttl\":14400,\"record_type\":\"TXT\",\"data\":[\"$DKIM\"]}" \
  add='{"dname":"rsend","ttl":14400,"record_type":"CNAME","data":["rsend-euw1.forge.rmta.net."]}' \
  add='{"dname":"send","ttl":14400,"record_type":"CNAME","data":["send.forge.rmta.net."]}' \
  | php -r '$d=json_decode(stream_get_contents(STDIN),true); echo ($d["result"]["status"]??0) ? "DNS records added.\n" : "FAILED: ".json_encode($d["result"]["errors"]??$d)."\n";'
sleep 3
for h in resend._domainkey.$Z rsend.$Z send.$Z; do echo "$h -> $(dig +short @$(dig +short NS $Z | head -1) $h ANY | head -2 | tr '\n' ' ')"; done
