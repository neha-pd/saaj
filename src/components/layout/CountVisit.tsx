"use client";

import { useEffect } from "react";
import { count } from "@/lib/visits";

export function CountVisit() {
  useEffect(() => count("visit"), []);
  return null;
}
