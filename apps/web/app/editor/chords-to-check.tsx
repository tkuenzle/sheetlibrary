import "./chords-to-check.css";

import { type ChordSheet, hasAlternatives } from "chordsheet";

import { Button } from "../ui/button";

// The note above a sheet with chords to check: chords with alternatives,
// which the editor highlights. "Keep all" drops every chord's alternatives.
// See openspec/specs/sheet-page.
export function ChordsToCheck({
  count,
  disabled = false,
  onKeepAll,
}: {
  count: number;
  // While the sheet is read-only.
  disabled?: boolean;
  onKeepAll: () => void;
}) {
  return (
    <div className="chords-to-check" role="note">
      <p>
        {count === 1 ? (
          <>
            <strong>1 chord</strong> is highlighted because other chords are
            likely there too. Open it to try them.
          </>
        ) : (
          <>
            <strong>{count} chords</strong> are highlighted because other chords
            are likely there too. Open one to try them.
          </>
        )}
      </p>
      <Button
        variant="text"
        size="small"
        disabled={disabled}
        onClick={onKeepAll}
      >
        Keep all
      </Button>
    </div>
  );
}

// How many of the sheet's chords have alternatives.
export function countChordsToCheck(sheet: ChordSheet): number {
  return sheet.sections
    .flatMap((section) => section.lines.flatMap((line) => line.chords))
    .filter(hasAlternatives).length;
}
