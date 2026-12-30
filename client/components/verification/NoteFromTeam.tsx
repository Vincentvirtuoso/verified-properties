export function NoteFromTeam({ note }: { note: string }) {
  return (
    <div className="rounded-lg bg-muted/30 px-3 py-2 text-sm">
      <p className="font-medium text-foreground">Note from our team</p>
      <p className="text-muted">{note}</p>
    </div>
  );
}
