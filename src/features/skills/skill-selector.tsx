"use client";

import { useEffect, useState, useTransition } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { searchSkillTags } from "@/features/skills/actions";

export interface SelectedSkillTag {
  id: string;
  name: string;
}

interface SkillSelectorProps {
  selectedSkills: readonly SelectedSkillTag[];
  onAddSkill: (input: { skillId?: string; name: string }) => Promise<void> | void;
  onRemoveSkill: (skillId: string) => Promise<void> | void;
  disabled?: boolean;
  placeholder?: string;
}

export function SkillSelector({
  selectedSkills,
  onAddSkill,
  onRemoveSkill,
  disabled = false,
  placeholder = "Ketik nama skill (contoh: Desain Grafis, Public Speaking)...",
}: SkillSelectorProps) {
  const [input, setInput] = useState("");
  const [suggestions, setSuggestions] = useState<SelectedSkillTag[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const trimmed = input.trim();
    if (!trimmed) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      const res = await searchSkillTags({ query: trimmed });
      if (!cancelled) {
        if (res.success) {
          const selectedNames = new Set(
            selectedSkills.map((s) => s.name.trim().toLowerCase())
          );
          setSuggestions(
            res.data.filter(
              (item) => !selectedNames.has(item.name.trim().toLowerCase())
            )
          );
        } else {
          setSuggestions([]);
        }
        setIsSearching(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [input, selectedSkills]);

  const visibleSuggestions = input.trim() ? suggestions : [];

  function handleAddFreeForm() {
    const trimmed = input.trim();
    if (!trimmed) return;
    if (trimmed.length > 50) {
      toast.error("Nama skill maksimal 50 karakter.");
      return;
    }
    startTransition(async () => {
      await onAddSkill({ name: trimmed });
      setInput("");
      setSuggestions([]);
    });
  }

  function handlePickSuggestion(suggestion: SelectedSkillTag) {
    startTransition(async () => {
      await onAddSkill({ skillId: suggestion.id, name: suggestion.name });
      setInput("");
      setSuggestions([]);
    });
  }

  function handleRemove(skillId: string) {
    startTransition(async () => {
      await onRemoveSkill(skillId);
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input
          type="text"
          maxLength={50}
          value={input}
          disabled={disabled || isPending}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAddFreeForm();
            }
          }}
          placeholder={placeholder}
          className="flex h-9 flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
        />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={disabled || isPending || input.trim().length === 0}
          onClick={handleAddFreeForm}
        >
          Tambah
        </Button>
      </div>

      {isSearching ? (
        <p className="text-xs text-muted-foreground">Mencari saran skill...</p>
      ) : null}

      {visibleSuggestions.length > 0 ? (
        <div className="rounded-md border border-border bg-popover p-2 shadow-xs">
          <p className="mb-1.5 px-1 text-xs font-medium text-muted-foreground">
            Saran skill populer
          </p>
          <div className="flex flex-wrap gap-1.5">
            {visibleSuggestions.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={disabled || isPending}
                onClick={() => handlePickSuggestion(item)}
                className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                + {item.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {selectedSkills.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {selectedSkills.map((skill) => (
            <span
              key={skill.id}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground"
            >
              <span>{skill.name}</span>
              <button
                type="button"
                aria-label={`Hapus skill ${skill.name}`}
                disabled={disabled || isPending}
                onClick={() => handleRemove(skill.id)}
                className="rounded-full p-0.5 hover:bg-muted"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Belum ada tag skill yang ditambahkan.
        </p>
      )}
    </div>
  );
}
