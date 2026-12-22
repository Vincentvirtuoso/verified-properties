"use client";

import Link from "next/link";
import { LuEllipsis } from "react-icons/lu";
import {
  Dropdown,
  DropdownTrigger,
  DropdownContent,
  DropdownItem,
} from "@affilhomes/shared/ui/Dropdown"; // confirm the path

export type OverflowItem =
  | { label: string; href: string; icon?: React.ReactNode }
  | {
      label: string;
      onClick: () => void;
      icon?: React.ReactNode;
      destructive?: boolean;
    };

export function OverflowMenu({
  items,
  label = "More actions",
}: {
  items: OverflowItem[];
  label?: string;
}) {
  return (
    <Dropdown placement="bottom-end">
      <DropdownTrigger
        aria-label={label}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-secondary hover:text-foreground"
      >
        <LuEllipsis className="h-4 w-4" />
      </DropdownTrigger>

      <DropdownContent className="min-w-44">
        {items.map((item) =>
          "href" in item ? (
            <Link key={item.label} href={item.href} className="block">
              <DropdownItem icon={item.icon}>{item.label}</DropdownItem>
            </Link>
          ) : (
            <DropdownItem
              key={item.label}
              icon={item.icon}
              destructive={item.destructive}
              onClick={item.onClick}
            >
              {item.label}
            </DropdownItem>
          ),
        )}
      </DropdownContent>
    </Dropdown>
  );
}
