{{- $me := hugo.Data.site -}}
{{- $w := $me.whois | default dict -}}
{{- printf "# %s\n" $w.name -}}
{{- $p := slice -}}
{{- with $w.profession }}{{ $p = $p | append . }}{{ end -}}
{{- with $w.location }}{{ $p = $p | append . }}{{ end -}}
{{- with $w.homepage }}{{ $p = $p | append (printf "[%s](%s)" (strings.TrimPrefix "https://" .) .) }}{{ end -}}
{{- with $p }}{{ printf "\n%s\n" (delimit . " · ") }}{{ end -}}
{{- $s := slice -}}
{{- range $me.social }}{{ $s = $s | append (printf "[%s](%s)" .name .url) }}{{ end -}}
{{- with $s }}{{ printf "\n%s\n" (delimit . " · ") }}{{ end -}}
{{- with $w.quote }}{{ printf "\n> %s\n" . }}{{ end -}}
{{- with $me.work }}{{ "\n## Experience\n" }}{{ range . }}{{ printf "\n### %s\n\n**%s**, %s  \n*%s – %s*\n" .title .org .place .from .to }}{{ with .summary }}{{ printf "\n%s\n" . }}{{ end }}{{ end }}{{ end -}}
{{- with $me.education }}{{ "\n## Education\n" }}{{ range . }}{{ printf "\n### %s\n\n*%s*\n" .degree (print .year) }}{{ end }}{{ end -}}
{{- if or $me.skills $me.softskills $me.languages }}{{ "\n## Skills\n\n" }}{{ end -}}
{{- with $me.skills }}{{ $n := slice }}{{ range . }}{{ $n = $n | append .name }}{{ end }}{{ printf "**Skills:** %s  \n" (delimit $n ", ") }}{{ end -}}
{{- with $me.softskills }}{{ $n := slice }}{{ range . }}{{ $n = $n | append .name }}{{ end }}{{ printf "**Soft skills:** %s  \n" (delimit $n ", ") }}{{ end -}}
{{- with $me.languages }}{{ $n := slice }}{{ range . }}{{ $n = $n | append .name }}{{ end }}{{ printf "**Languages:** %s\n" (delimit $n ", ") }}{{ end -}}
