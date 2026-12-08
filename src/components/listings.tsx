import { ChannelIcon } from "@/components/channel-icon";
import { listingUrl } from "@/lib/domain/external-ids";

/** Os IDs de anúncio de um Imóvel, um por canal, com link quando dá para abrir o anúncio. */
export function Listings({ channels, listings = {} }: { channels: { id: number; name: string; icon: string }[]; listings?: Record<number, string> }) {
  const shown = channels.filter((c) => listings[c.id]);
  if (shown.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {shown.map((c) => {
        const url = listingUrl(c.icon, listings[c.id]);
        return (
          <li key={c.id} className="inline-flex items-center gap-1.5">
            <ChannelIcon icon={c.icon} className="size-4" />
            <span className="text-muted-foreground">Anúncio no {c.name}:</span>
            {url ? (
              <a href={url} target="_blank" rel="noreferrer" className="text-primary font-semibold underline-offset-4 hover:underline">
                {listings[c.id]}
              </a>
            ) : (
              <b>{listings[c.id]}</b>
            )}
          </li>
        );
      })}
    </ul>
  );
}
