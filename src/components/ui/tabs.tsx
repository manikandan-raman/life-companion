"use client"

import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "@/lib/utils"

function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

interface ClipInset {
  top: number
  right: number
  bottom: number
  left: number
}

function toClipPath(inset: ClipInset, radius: string): string {
  return `inset(${inset.top}px ${inset.right}px ${inset.bottom}px ${inset.left}px round ${radius})`
}

interface TabsListProps
  extends React.ComponentProps<typeof TabsPrimitive.List> {
  indicatorClassName?: string
  indicatorRadius?: string
}

function TabsList({
  className,
  indicatorClassName,
  indicatorRadius,
  children,
  ...props
}: TabsListProps) {
  const listRef = React.useRef<HTMLDivElement | null>(null)
  const indicatorRef = React.useRef<HTMLSpanElement | null>(null)
  const prevInsetRef = React.useRef<ClipInset | null>(null)
  const activeAnimRef = React.useRef<Animation | null>(null)

  const resolvedRadius =
    indicatorRadius ??
    (indicatorClassName?.includes("rounded-full") ||
    className?.includes("rounded-full")
      ? "9999px"
      : "6px")

  React.useLayoutEffect(() => {
    const listEl = listRef.current
    const indicatorEl = indicatorRef.current
    if (!listEl || !indicatorEl) return

    const measure = (allowAnimate: boolean) => {
      const activeEl = listEl.querySelector<HTMLElement>(
        '[data-slot="tabs-trigger"][data-state="active"]'
      )
      if (!activeEl) return

      const next: ClipInset = {
        top: activeEl.offsetTop,
        left: activeEl.offsetLeft,
        right: Math.max(
          0,
          listEl.clientWidth - (activeEl.offsetLeft + activeEl.offsetWidth)
        ),
        bottom: Math.max(
          0,
          listEl.clientHeight - (activeEl.offsetTop + activeEl.offsetHeight)
        ),
      }

      const prev = prevInsetRef.current
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches

      // Cancel any in-flight animation smoothly, capturing its current frame if animating
      const wasRunning =
        activeAnimRef.current?.playState === "running" &&
        typeof window !== "undefined"
      const currentComputedClip = wasRunning
        ? window.getComputedStyle(indicatorEl).clipPath
        : null

      activeAnimRef.current?.cancel()
      activeAnimRef.current = null

      const targetClip = toClipPath(next, resolvedRadius)

      if (
        !allowAnimate ||
        !prev ||
        prefersReduced ||
        typeof indicatorEl.animate !== "function" ||
        (prev.left === next.left &&
          prev.right === next.right &&
          prev.top === next.top &&
          prev.bottom === next.bottom)
      ) {
        prevInsetRef.current = next
        indicatorEl.style.opacity = "1"
        indicatorEl.style.clipPath = targetClip
        return
      }

      // Single GPU-composited clip-path stretch-and-settle (zero layout thrash, crisp rounded edges)
      const stretched: ClipInset = {
        top: next.top,
        bottom: next.bottom,
        left: Math.min(prev.left, next.left),
        right: Math.min(prev.right, next.right),
      }

      const startClip =
        currentComputedClip && currentComputedClip.startsWith("inset(")
          ? currentComputedClip
          : toClipPath(prev, resolvedRadius)

      prevInsetRef.current = next
      indicatorEl.style.opacity = "1"
      indicatorEl.style.clipPath = targetClip

      const anim = indicatorEl.animate(
        [
          { clipPath: startClip },
          { clipPath: toClipPath(stretched, resolvedRadius), offset: 0.34 },
          { clipPath: targetClip },
        ],
        {
          duration: 360,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        }
      )
      activeAnimRef.current = anim
      anim.onfinish = () => {
        if (activeAnimRef.current === anim) {
          activeAnimRef.current = null
        }
      }
    }

    measure(false)

    const mutationObserver = new MutationObserver(() => {
      measure(true)
    })
    mutationObserver.observe(listEl, {
      attributes: true,
      attributeFilter: ["data-state"],
      subtree: true,
    })

    const resizeObserver = new ResizeObserver(() => {
      measure(false)
    })
    resizeObserver.observe(listEl)

    return () => {
      activeAnimRef.current?.cancel()
      activeAnimRef.current = null
      mutationObserver.disconnect()
      resizeObserver.disconnect()
    }
  }, [resolvedRadius])

  return (
    <TabsPrimitive.List
      ref={listRef}
      data-slot="tabs-list"
      className={cn(
        "relative bg-muted text-muted-foreground inline-flex h-9 w-fit items-center justify-center rounded-lg p-[3px]",
        className
      )}
      {...props}
    >
      <span
        ref={indicatorRef}
        aria-hidden="true"
        data-slot="tabs-indicator"
        className={cn(
          "pointer-events-none absolute inset-0 bg-background dark:bg-card will-change-[clip-path]",
          indicatorClassName
        )}
        style={{ opacity: 0 }}
      />
      {children}
    </TabsPrimitive.List>
  )
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "relative z-10 data-[state=active]:text-foreground focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:outline-ring text-muted-foreground inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-2 py-1 text-sm font-medium whitespace-nowrap transition-colors duration-200 ease-out active:scale-[0.97] focus-visible:ring-[3px] focus-visible:outline-1 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 outline-none data-[state=active]:animate-tab-enter", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
