import type { ReactNode } from "react";
import { useScrollReveal } from "../hooks/useScrollReveal";

export type RevealDirection = "up" | "left" | "scale";

interface RevealProps {
  children: ReactNode;
  direction?: RevealDirection;
  delayMs?: number;
  className?: string;
  id?: string;
}

/**
 * Scroll-On Animation (SOA) container that smoothly animates children into view on scroll.
 */
export function Reveal({
  children,
  direction = "up",
  delayMs = 0,
  className = "",
  id,
}: RevealProps) {
  const { ref, isVisible } = useScrollReveal<HTMLDivElement>();

  return (
    <div
      ref={ref}
      id={id}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`soa-reveal soa-reveal--${direction} ${isVisible ? "soa-reveal--visible" : ""} ${className}`.trim()}
    >
      {children}
    </div>
  );
}
