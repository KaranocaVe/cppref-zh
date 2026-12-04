"use client"

import { useEffect, useState } from "react"
import {
  transformerNotationDiff,
  transformerNotationFocus,
  transformerNotationHighlight,
} from "@shikijs/transformers"
import { FileIcon } from "lucide-react"
import type { HighlighterCore } from "shiki/core"

import { cn } from "@/lib/utils"

let highlighterPromise: Promise<HighlighterCore> | null = null

async function getCppHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = (async () => {
      const [{ createHighlighterCore }, { createJavaScriptRegexEngine }, cppLang, lightTheme, darkTheme] =
        await Promise.all([
          import("shiki/core"),
          import("shiki/engine/javascript"),
          import("shiki/langs/cpp.mjs"),
          import("shiki/themes/github-light.mjs"),
          import("shiki/themes/github-dark.mjs"),
        ])

      return createHighlighterCore({
        themes: [lightTheme.default, darkTheme.default],
        langs: [cppLang.default],
        engine: createJavaScriptRegexEngine(),
      })
    })()
  }
  return highlighterPromise
}

interface CodeComparisonProps {
  beforeCode: string
  afterCode: string
  language: string
  filename: string
  lightTheme: string
  darkTheme: string
  highlightColor?: string
}

export function CodeComparison({
  beforeCode,
  afterCode,
  language,
  filename,
  lightTheme,
  darkTheme,
  highlightColor = "#ff3333",
}: CodeComparisonProps) {
  const [highlightedBefore, setHighlightedBefore] = useState("")
  const [highlightedAfter, setHighlightedAfter] = useState("")
  const hasLeftFocus = highlightedBefore.includes('class="line focused"')
  const hasRightFocus = highlightedAfter.includes('class="line focused"')

  useEffect(() => {
    let active = true
    async function highlightCode() {
      try {
        const highlighter = await getCppHighlighter()
        const transformers = [
          transformerNotationHighlight({ matchAlgorithm: "v3" }),
          transformerNotationDiff({ matchAlgorithm: "v3" }),
          transformerNotationFocus({ matchAlgorithm: "v3" }),
        ]

        const before = highlighter.codeToHtml(beforeCode, {
          lang: language || "cpp",
          themes: { light: lightTheme, dark: darkTheme },
          transformers,
        })
        const after = highlighter.codeToHtml(afterCode, {
          lang: language || "cpp",
          themes: { light: lightTheme, dark: darkTheme },
          transformers,
        })
        if (active) {
          setHighlightedBefore(before)
          setHighlightedAfter(after)
        }
      } catch (error) {
        console.error("Error highlighting code:", error)
        if (active) {
          setHighlightedBefore(`<pre>${beforeCode}</pre>`)
          setHighlightedAfter(`<pre>${afterCode}</pre>`)
        }
      }
    }
    highlightCode()
    return () => {
      active = false
    }
  }, [beforeCode, afterCode, language, lightTheme, darkTheme])

  const renderCode = (code: string, highlighted: string) => {
    if (highlighted) {
      return (
        <div
          style={{ "--highlight-color": highlightColor } as React.CSSProperties}
          className={cn(
            "bg-background h-full w-full overflow-x-auto font-mono text-xs leading-relaxed",
            "[&>pre]:h-full [&>pre]:min-w-full [&>pre]:w-max [&>pre]:py-3",
            "dark:[&>pre]:bg-(--shiki-dark-bg)! dark:[&>pre]:text-(color:--shiki-dark)!",
            "dark:[&_span]:[font-weight:var(--shiki-dark-font-weight)]! dark:[&_span]:text-(color:--shiki-dark)! dark:[&_span]:[font-style:var(--shiki-dark-font-style)]! dark:[&_span]:[text-decoration:var(--shiki-dark-text-decoration)]!",
            "[&>pre>code]:inline-block! [&>pre>code]:w-full!",
            "[&>pre>code>span]:inline-block! [&>pre>code>span]:w-full [&>pre>code>span]:px-4 [&>pre>code>span]:py-0.5",
            "[&>pre>code>.highlighted]:inline-block [&>pre>code>.highlighted]:w-full [&>pre>code>.highlighted]:bg-(--highlight-color)!",
            "group-hover/left:[&>pre>code>:not(.focused)]:opacity-100! group-hover/left:[&>pre>code>:not(.focused)]:blur-none!",
            "group-hover/right:[&>pre>code>:not(.focused)]:opacity-100! group-hover/right:[&>pre>code>:not(.focused)]:blur-none!",
            "[&>pre>code>.add]:bg-[rgba(16,185,129,.16)] [&>pre>code>.remove]:bg-[rgba(244,63,94,.16)]",
            "group-hover/left:[&>pre>code>:not(.focused)]:transition-all group-hover/left:[&>pre>code>:not(.focused)]:duration-300",
            "group-hover/right:[&>pre>code>:not(.focused)]:transition-all group-hover/right:[&>pre>code>:not(.focused)]:duration-300"
          )}
          dangerouslySetInnerHTML={{ __html: highlighted }}
        />
      )
    } else {
      return (
        <pre className="bg-background text-foreground h-full overflow-auto p-4 font-mono text-xs">
          {code}
        </pre>
      )
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="group border-border relative w-full overflow-hidden rounded-xl border">
        <div className="relative grid md:grid-cols-2">
          <div
            className={cn(
              "leftside group/left border-border md:border-r min-w-0",
              hasLeftFocus &&
                "[&>div>pre>code>:not(.focused)]:opacity-50! [&>div>pre>code>:not(.focused)]:blur-[0.095rem]!",
              "[&>div>pre>code>:not(.focused)]:transition-all [&>div>pre>code>:not(.focused)]:duration-300"
            )}
          >
            <div className="border-border bg-muted/60 text-foreground flex items-center border-b px-3 py-2 text-xs font-medium">
              <FileIcon className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
              <span className="font-mono">{filename}</span>
              <span className="ml-auto hidden rounded bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400 md:block">
                传统写法
              </span>
            </div>
            {renderCode(beforeCode, highlightedBefore)}
          </div>
          <div
            className={cn(
              "rightside group/right border-border border-t md:border-t-0 min-w-0",
              hasRightFocus &&
                "[&>div>pre>code>:not(.focused)]:opacity-50! [&>div>pre>code>:not(.focused)]:blur-[0.095rem]!",
              "[&>div>pre>code>:not(.focused)]:transition-all [&>div>pre>code>:not(.focused)]:duration-300"
            )}
          >
            <div className="border-border bg-muted/60 text-foreground flex items-center border-b px-3 py-2 text-xs font-medium">
              <FileIcon className="mr-2 h-3.5 w-3.5 text-primary" />
              <span className="font-mono">{filename}</span>
              <span className="ml-auto hidden rounded bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 md:block">
                现代 C++
              </span>
            </div>
            {renderCode(afterCode, highlightedAfter)}
          </div>
        </div>
        <div className="border-border bg-card text-foreground absolute top-1/2 left-1/2 hidden h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border font-mono text-[11px] font-bold shadow-sm md:flex">
          VS
        </div>
      </div>
    </div>
  )
}
