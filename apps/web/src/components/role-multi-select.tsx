'use client';

import { ChevronDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { Role } from '@/lib/types';

export function RoleMultiSelect({
  roles,
  value,
  onChange,
  disabled,
  placeholder = 'Chọn quyền hạn',
}: {
  roles: Role[];
  value: number[];
  onChange: (ids: number[]) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const selectedRoles = roles.filter((role) => value.includes(role.id));

  const toggle = (id: number, checked: boolean) => {
    if (checked) {
      onChange([...new Set([...value, id])]);
    } else {
      onChange(value.filter((roleId) => roleId !== id));
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          className="h-auto min-h-9 w-full justify-between py-1 font-normal"
        >
          {selectedRoles.length === 0 ? (
            <span className="text-muted-foreground">{placeholder}</span>
          ) : (
            <div className="flex flex-wrap gap-1 text-left">
              {selectedRoles.map((role) => (
                <Badge key={role.id} variant="secondary" className="font-normal">
                  {role.name}
                </Badge>
              ))}
            </div>
          )}
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" align="start">
        <DropdownMenuLabel>Quyền hạn</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {roles.length === 0 ? (
          <DropdownMenuItem disabled>Chưa có vai trò</DropdownMenuItem>
        ) : (
          roles.map((role) => (
            <DropdownMenuCheckboxItem
              key={role.id}
              className="pl-2 pr-8 [&>span:first-child]:left-auto [&>span:first-child]:right-2"
              checked={value.includes(role.id)}
              disabled={disabled}
              onSelect={(event) => event.preventDefault()}
              onCheckedChange={(checked) => toggle(role.id, checked === true)}
            >
              {role.name}
            </DropdownMenuCheckboxItem>
          ))
        )}
        {roles.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={disabled || value.length === 0}
              onSelect={(event) => {
                event.preventDefault();
                onChange([]);
              }}
            >
              Bỏ chọn tất cả
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
