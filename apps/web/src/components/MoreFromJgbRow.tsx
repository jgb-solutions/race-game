import { iconPath, otherJgbProducts } from '@race/core/jgb-products'
import { useState } from 'react'
import { useT } from '@/lib/i18n'
import { Icon } from './Icon'
import { LinkCard } from './LinkCard'
import { ScrollRow } from './ScrollRow'
import { SectionHeading } from './SectionHeading'

/**
 * The template's example of a sideways list: a ScrollRow (‹ › arrows, no scrollbar) of LinkCards (the
 * whole card, icon included, is one link) with an action button inside each card that stays a
 * separate control ("Copy link"), filled with the other JGB Solutions products. Copy the pattern
 * for the site's own rows (a play or save button goes where "Copy link" is), then remove this one.
 */
export function MoreFromJgbRow() {
  const t = useT()
  return (
    <section className="mt-12">
      <ScrollRow
        label={t('layout.moreFromJgb')}
        heading={
          <SectionHeading icon="grid" accent={3}>
            {t('layout.moreFromJgb')}
          </SectionHeading>
        }
        className="gap-4 pb-1"
      >
        {otherJgbProducts('race').map((product) => {
          const icon = iconPath(product)
          return (
            <LinkCard
              key={product.id}
              as="li"
              className="relative w-56 card p-4 pb-16 transition hover:bg-raised"
              image={
                icon ? (
                  <img src={icon} alt="" width={64} height={64} loading="lazy" className="mb-3 size-16 rounded-xl" />
                ) : (
                  <span aria-hidden="true" className="mb-3 block size-16 rounded-xl bg-raised" />
                )
              }
              heading={
                <h3 className="font-bold">
                  <a href={product.url} target="_blank" rel="noopener">
                    {product.name}
                  </a>
                </h3>
              }
            >
              <p className="mt-1 text-sm text-muted">{product.tagline}</p>
              <CopyLinkButton url={product.url} name={product.name} />
            </LinkCard>
          )
        })}
      </ScrollRow>
    </section>
  )
}

/** The card's own action, at its bottom right: a 44 px button above the card's link. */
function CopyLinkButton({ url, name }: { url: string; name: string }) {
  const t = useT()
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // No clipboard (an older browser, or no permission): nothing to undo.
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? t('share.copiedNamed', { name }) : t('share.copyNamed', { name })}
      title={t('share.copy')}
      className="absolute right-3 bottom-3 inline-flex size-11 items-center justify-center rounded-full border-2 border-edge bg-surface transition hover:bg-raised"
    >
      <Icon name={copied ? 'check' : 'link'} />
    </button>
  )
}
