import type { ReactNode } from "react";
import { ICON_SIZE, IconAlert, IconCheck } from "./icons.js";
import styles from "./notice.module.css";

interface NoticeProps {
  tone: "error" | "info" | "success";
  announce?: boolean;
  children: ReactNode;
}

export function Notice({ tone, announce = false, children }: NoticeProps) {
  const Icon = tone === "success" ? IconCheck : IconAlert;
  const role = tone === "error" ? "alert" : announce || tone === "success" ? "status" : undefined;

  return (
    <p className={`${styles.notice} ${styles[tone]}`} role={role}>
      <Icon size={ICON_SIZE.sm} />
      <span>{children}</span>
    </p>
  );
}
