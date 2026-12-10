import { Button, type ButtonProps } from "./button.js";

export interface IconButtonProps extends Omit<ButtonProps, "iconOnly" | "variant"> {
  title: string;
  active?: boolean;
  danger?: boolean;
}

export function IconButton({ title, active, danger, ...props }: IconButtonProps) {
  const variant = danger ? "danger" : active ? "selected" : "neutral";

  return (
    <Button
      title={title}
      aria-label={title}
      aria-pressed={active}
      variant={variant}
      iconOnly
      {...props}
    />
  );
}
