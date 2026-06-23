"use client"

import { useCallback, useMemo, useState } from "react"
import { Copy, Eraser, FileCode2 } from "lucide-react"
import { toast } from "sonner"
import { BadgeStatus } from "@/components/badge-status"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { ModalWrapper } from "./modal-wrapper"

type SelectorKind = "id" | "class" | "attribute" | "position"

type SelectorEntry = {
  selector: string
  kind: SelectorKind
  matchCount: number
}

type SelectorSuggestion = {
  tag: string
  parentTag: string | null
  innerSnippet: string
  attrs: string
  selectors: SelectorEntry[]
}

function selectorKind(sel: string): SelectorKind {
  if (sel.startsWith("#")) return "id"
  if (sel.startsWith(".")) return "class"
  if (sel.includes(":nth-of-type")) return "position"
  return "attribute"
}

function kindLabel(kind: SelectorKind): string {
  switch (kind) {
    case "id": return "ID"
    case "class": return "Class"
    case "attribute": return "Attr"
    case "position": return "Posicion"
  }
}

function kindBadgeVariant(kind: SelectorKind): "green" | "blue" | "orange" | "gray" {
  switch (kind) {
    case "id": return "green"
    case "class": return "blue"
    case "attribute": return "orange"
    case "position": return "gray"
  }
}

function generateIdSelector(id: string): string | null {
  if (!id || !/^[\w-]+$/.test(id)) return null
  return `#${CSS.escape(id)}`
}

function generateClassSelectors(classes: string[]): string[] {
  const valid = classes.filter((c) => /^[\w-]+$/.test(c))
  if (valid.length === 0) return []
  return valid.map((c) => `.${CSS.escape(c)}`)
}

function generateAttrSelectors(el: Element): string[] {
  const attrs = el.attributes
  const result: string[] = []

  for (let i = 0; i < attrs.length; i++) {
    const attr = attrs[i]
    if (attr.name === "id" || attr.name === "class") continue
    const value = attr.value.replace(/"/g, '\\"')
    result.push(`${el.tagName.toLowerCase()}[${attr.name}="${value}"]`)
  }

  return result
}

function computeNthOfType(el: Element, tag: string): number {
  let index = 1
  let sibling = el.previousElementSibling
  while (sibling) {
    if (sibling.tagName.toLowerCase() === tag) index++
    sibling = sibling.previousElementSibling
  }
  return index
}

function countMatches(doc: Document, selector: string): number {
  try {
    return doc.querySelectorAll(selector).length
  } catch {
    return 0
  }
}

function analyzeHtml(html: string): SelectorSuggestion[] {
  const parser = new DOMParser()
  const doc = parser.parseFromString(html, "text/html")
  const all = doc.body.querySelectorAll("*")
  const seen = new Set<string>()
  const results: SelectorSuggestion[] = []

  for (const el of all) {
    const tag = el.tagName.toLowerCase()
    if (tag === "script" || tag === "style") continue
    if (el.closest("script") || el.closest("style")) continue

    const selectors: SelectorEntry[] = []

    const idSel = generateIdSelector(el.id)
    if (idSel) {
      selectors.push({
        selector: idSel,
        kind: "id",
        matchCount: countMatches(doc, idSel),
      })
    }

    const classSels = generateClassSelectors(Array.from(el.classList))
    for (const cs of classSels) {
      selectors.push({
        selector: cs,
        kind: "class",
        matchCount: countMatches(doc, cs),
      })
    }

    const attrSels = generateAttrSelectors(el)
    for (const as of attrSels) {
      selectors.push({
        selector: as,
        kind: "attribute",
        matchCount: countMatches(doc, as),
      })
    }

    const nth = `${tag}:nth-of-type(${computeNthOfType(el, tag)})`
    selectors.push({
      selector: nth,
      kind: "position",
      matchCount: countMatches(doc, nth),
    })

    if (selectors.length === 0) continue

    const key = selectors[0].selector
    if (seen.has(key)) continue
    seen.add(key)

    const parent = el.parentElement
    const parentTag = parent && parent.tagName.toLowerCase() !== "body"
      ? parent.tagName.toLowerCase()
      : null

    const innerText = (el.textContent ?? "").trim().slice(0, 80)
    const innerSnippet = innerText || `<${tag} />`

    const attrsArr: string[] = []
    for (let i = 0; i < el.attributes.length; i++) {
      const a = el.attributes[i]
      if (a.name !== "id" && a.name !== "class") {
        attrsArr.push(`${a.name}="${a.value}"`)
      }
    }

    results.push({
      tag,
      parentTag,
      innerSnippet,
      attrs: attrsArr.join(" "),
      selectors,
    })
  }

  results.sort((a, b) => {
    const aBest = a.selectors.findIndex((s) => s.matchCount === 1)
    const bBest = b.selectors.findIndex((s) => s.matchCount === 1)
    return aBest - bBest
  })

  return results
}

export function SelectorBuilderModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [html, setHtml] = useState("")
  const [suggestions, setSuggestions] = useState<SelectorSuggestion[]>([])

  const handleAnalyze = useCallback(() => {
    if (!html.trim()) {
      toast.error("Pega el codigo HTML antes de analizar")
      return
    }
    const result = analyzeHtml(html)
    setSuggestions(result)
  }, [html])

  const handleClear = useCallback(() => {
    setHtml("")
    setSuggestions([])
  }, [])

  const copySelector = useCallback(async (selector: string) => {
    try {
      await navigator.clipboard.writeText(selector)
      toast.success("Selector copiado", {
        description: `"${selector}" esta listo para pegarse.`,
      })
    } catch {
      toast.error("No fue posible copiar el selector")
    }
  }, [])

  const count = useMemo(() => {
    if (!html.trim()) return 0
    const lines = html.split("\n").filter((l) => l.trim()).length
    return lines
  }, [html])

  return (
    <ModalWrapper open={open} onClose={onClose} title="Selector avanzado" size="large">
      <div className="grid gap-5">
        <p className="text-sm text-muted-foreground">
          Pega el HTML del elemento y Centinela analizara la estructura para recomendarte los selectores mas adecuados.
        </p>

        <div className="grid gap-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              Codigo fuente HTML
            </label>
            {count > 0 && (
              <span className="text-xs text-muted-foreground">
                {count} linea{count !== 1 ? "s" : ""}
              </span>
            )}
          </div>
          <Textarea
            placeholder="<div class='producto'>  <h2 class='titulo'>...</h2>  <span class='precio'>...</span></div>"
            value={html}
            onChange={(e) => setHtml(e.target.value)}
            rows={7}
            className="font-mono text-sm"
          />
          <div className="flex items-center gap-2">
            <Button onClick={handleAnalyze} disabled={!html.trim()}>
              <FileCode2 className="size-4" />
              Analizar
            </Button>
            <Button variant="ghost" size="sm" onClick={handleClear} disabled={!html.trim() && suggestions.length === 0}>
              <Eraser className="size-4" />
              Limpiar
            </Button>
          </div>
        </div>

        {suggestions.length > 0 && (
          <div className="grid gap-4">
            <div className="flex items-center justify-between border-b border-border pb-1">
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                {suggestions.length} elemento{suggestions.length !== 1 ? "s" : ""} encontrado{suggestions.length !== 1 ? "s" : ""}
              </p>
            </div>
            <div className="grid gap-4 max-h-[420px] overflow-auto pr-1">
              {suggestions.map((item) => (
                <div key={item.selectors[0].selector} className="rounded-xl border border-border bg-muted/20">
                  <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/30 px-3 py-2">
                    <BadgeStatus variant="gray" className="font-mono text-xs">{item.tag}</BadgeStatus>
                    {item.parentTag && (
                      <span className="text-xs text-muted-foreground">
                        &lt; {item.parentTag}
                      </span>
                    )}
                    {item.innerSnippet && (
                      <span className="ml-auto max-w-[320px] truncate text-xs text-muted-foreground italic" title={item.innerSnippet}>
                        {item.innerSnippet}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-[auto_1fr_auto_auto] gap-x-3 gap-y-1 p-3 text-sm items-center">
                    <div className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Tipo</div>
                    <div className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Selector</div>
                    <div className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground text-right">Coinc.</div>
                    <div></div>

                    {item.selectors.map((entry) => (
                      <div key={entry.selector} className="contents">
                        <BadgeStatus variant={kindBadgeVariant(entry.kind)} className="text-[10px]">
                          {kindLabel(entry.kind)}
                        </BadgeStatus>
                        <code className="truncate text-sm text-foreground font-mono" title={entry.selector}>
                          {entry.selector}
                        </code>
                        <span className="text-right text-xs text-muted-foreground">
                          {entry.matchCount}
                        </span>
                        <Button
                          variant="outline"
                          size="icon-xs"
                          onClick={() => copySelector(entry.selector)}
                          title="Copiar selector"
                          aria-label={`Copiar ${entry.selector}`}
                        >
                          <Copy className="size-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {suggestions.length === 0 && html.trim() && (
          <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
            No se encontraron elementos con selectores identificables en el HTML proporcionado.
          </div>
        )}
      </div>
    </ModalWrapper>
  )
}
