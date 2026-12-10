#!/bin/bash
# Fix resend._domainkey: cPanel's uapi read "+" as a space. Send it as %2B.
Z=giftnify.app
DKIM='p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC0KIErSlgzvPJT1qN0DsEjjuIaKVTDiLx2tR0DaDZ4s6m88hLYqTLLwXMewnIEfj5BURLF3OWnEVOcsMHBhgZuiM/5ZTxfkzYKhRSEHqB2K8YS0cENWY/mn81kk3qw6qmeKaBgvKHtLD0/CzAV6D+IcDawuq/IwmbUDWWMinftcwIDAQAB'
ENC=${DKIM//+/%2B}
J=$(uapi --output=json DNS parse_zone zone=$Z)
read SERIAL LINE <<<"$(php -r '
$d=json_decode(stream_get_contents(STDIN),true); $s=""; $l="";
foreach($d["result"]["data"] as $r){ if(($r["type"]??"")!=="record") continue;
  if($r["record_type"]==="SOA") $s=base64_decode($r["data_b64"][2]);
  if($r["record_type"]==="TXT" && rtrim(base64_decode($r["dname_b64"]),".")==="resend._domainkey") $l=$r["line_index"]; }
echo "$s $l";' <<<"$J")"
echo "serial=$SERIAL line=$LINE"
[ -n "$LINE" ] || { echo "Stopped: record not found"; exit 1; }
uapi --output=json DNS mass_edit_zone zone=$Z serial=$SERIAL \
  edit="{\"line_index\":$LINE,\"dname\":\"resend._domainkey\",\"ttl\":14400,\"record_type\":\"TXT\",\"data\":[\"$ENC\"]}" \
  | php -r '$d=json_decode(stream_get_contents(STDIN),true); echo ($d["result"]["status"]??0) ? "Fixed.\n" : "FAILED: ".json_encode($d["result"]["errors"]??$d)."\n";'
sleep 2
GOT=$(dig +short @dns1.namecheaphosting.com resend._domainkey.$Z TXT | tr -d '"')
echo "$GOT"
[ "$GOT" = "$DKIM" ] && echo "MATCH: published value is exactly what Resend expects" || echo "not matching yet (may need a minute to publish)"
