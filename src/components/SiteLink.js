"use client";

import Link, { useLinkStatus } from "next/link";
import { createContext, useContext, useEffect, useRef, useState } from "react";

const LeaveGuard = createContext(null);

export function NavigationProvider({ children }) {
  const guardRef = useRef(null);
  return <LeaveGuard.Provider value={guardRef}>{children}</LeaveGuard.Provider>;
}

export function useLeaveGuard(handler) {
  const guardRef = useContext(LeaveGuard);
  useEffect(() => {
    if (!guardRef) return;
    guardRef.current = handler;
    return () => {
      guardRef.current = null;
    };
  }, [guardRef, handler]);
}

function Pending() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span className="sr-only" data-navigating="" role="status">
      Cargando…
    </span>
  ) : null;
}

// Let Next handle modified clicks and new tabs. A normal navigation away
// from the player goes through its existing save and exit dialog.
export default function SiteLink({ href, children, ...props }) {
  const guardRef = useContext(LeaveGuard);
  // Fetch the route shell on intent. A catalogue may contain dozens of
  // dynamic links and should never request all those routes on first paint.
  const [intent, setIntent] = useState(false);
  function prepare() {
    if (!guardRef?.current) setIntent(true);
  }
  function navigate(event) {
    if (!guardRef?.current) return;
    event.preventDefault();
    guardRef.current(href);
  }
  function external(event) {
    if (
      event.currentTarget.origin === location.origin ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey ||
      event.currentTarget.target ||
      event.defaultPrevented
    )
      return;
    navigate(event);
  }
  return (
    <Link
      {...props}
      href={href}
      prefetch={intent ? null : false}
      onMouseEnter={prepare}
      onFocus={prepare}
      onTouchStart={prepare}
      onNavigate={navigate}
      onClick={external}
    >
      {children}
      <Pending />
    </Link>
  );
}
