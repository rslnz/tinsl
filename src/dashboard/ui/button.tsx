import type { ComponentPropsWithRef } from "react";
import styles from "./button.module.css";

export interface ButtonProps extends ComponentPropsWithRef<"button"> {
  variant?: "neutral" | "primary" | "danger" | "selected";
  size?: "xs";
  iconOnly?: boolean;
  quiet?: boolean;
}

export function Button({
  variant = "neutral",
  size,
  iconOnly = false,
  quiet = false,
  type = "button",
  className,
  ...props
}: ButtonProps) {
  const classes = [
    styles.button,
    variant !== "neutral" && styles[variant],
    size && styles[size],
    iconOnly && styles.icon,
    quiet && styles.quiet,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return <button type={type} className={classes} {...props} />;
}
