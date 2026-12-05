import { PortableText } from '@portabletext/react'

import { InstagramPost } from '@/components/instagram-posts'
import { TikTokPost } from '@/components/tiktok-posts'
import { TikTokProfile } from '@/components/tiktok-profile'
import { portableTextToPlainText } from '@/lib/sanity/portableText'
import { cn } from '@/lib/utils'

const slugify = (text) => {
  return text
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
}

const getBlockText = (value) => {
  return value?.children?.map((child) => child.text).join('') || ''
}

/* Social post blocks: Instagram and TikTok. */
const EMBED_TYPES = new Set(['instagramPost', 'tiktokPost'])

/*
 * Two or more social posts in a row (Instagram, TikTok, or both) become one grid
 * block, so they sit side by side in one row instead of stacking down the page.
 * A lone post stays a normal block.
 */
const groupEmbeds = (blocks) => {
  const grouped = []
  for (const block of blocks) {
    const previous = grouped.at(-1)
    if (!EMBED_TYPES.has(block?._type)) {
      grouped.push(block)
    } else if (previous?._type === 'embedGrid') {
      previous.posts.push(block)
    } else if (EMBED_TYPES.has(previous?._type)) {
      grouped[grouped.length - 1] = {
        _type: 'embedGrid',
        _key: `${previous._key}-grid`,
        posts: [previous, block],
      }
    } else {
      grouped.push(block)
    }
  }
  return grouped
}

const SocialPost = ({ value }) =>
  value._type === 'tiktokPost' ? <TikTokPost value={value} /> : <InstagramPost value={value} />

const portableTextComponents = {
  types: {
    // Pass only the data: these are client components, and PortableText also hands
    // over functions (renderNode) that cannot cross from a server component.
    instagramPost: ({ value }) => <InstagramPost value={value} />,
    tiktokPost: ({ value }) => <TikTokPost value={value} />,
    tiktokProfile: ({ value }) => <TikTokProfile value={value} />,
    embedGrid: ({ value }) => (
      <div className="embed-grid">
        {value.posts.map((post) => (
          <SocialPost key={post._key} value={post} />
        ))}
      </div>
    ),
  },
  block: {
    normal: ({ children }) => <p>{children}</p>,
    h2: ({ children, value }) => (
      <h2 id={slugify(getBlockText(value))} className="text-xl font-bold">
        {children}
      </h2>
    ),
    h3: ({ children, value }) => (
      <h3 id={slugify(getBlockText(value))} className="text-lg font-semibold">
        {children}
      </h3>
    ),
    h4: ({ children }) => <h4 className="text-[1rem] font-semibold">{children}</h4>,
    blockquote: ({ children }) => (
      <blockquote className="border-l-2 border-current pl-4 opacity-75">{children}</blockquote>
    ),
  },
  list: {
    bullet: ({ children }) => <ul className="list-disc space-y-1.5 pl-5 marker:text-current">{children}</ul>,
    number: ({ children }) => (
      <ol className="list-decimal space-y-1.5 pl-5 marker:text-current">{children}</ol>
    ),
  },
  listItem: {
    bullet: ({ children }) => <li className="pl-1">{children}</li>,
    number: ({ children }) => <li className="pl-1">{children}</li>,
  },
  marks: {
    strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
    em: ({ children }) => <em>{children}</em>,
    code: ({ children }) => (
      <code className="rounded bg-black/10 px-1 py-0.5 font-mono text-sm">{children}</code>
    ),
    link: ({ value, children }) => (
      <a
        href={value?.href}
        target={value?.blank ? '_blank' : undefined}
        rel={value?.blank ? 'noopener noreferrer' : undefined}
      >
        {children}
      </a>
    ),
  },
}

const PortableTextContent = ({ value, className, as: Tag = 'div', style }) => {
  if (!value) {
    return null
  }

  if (Array.isArray(value)) {
    return (
      <Tag className={cn('portable-text-content [&>*+*]:mt-4', className)} style={style}>
        <PortableText value={groupEmbeds(value)} components={portableTextComponents} />
      </Tag>
    )
  }

  const text = portableTextToPlainText(value)
  if (!text) {
    return null
  }

  return (
    <Tag className={cn('whitespace-pre-line', className)} style={style}>
      {text}
    </Tag>
  )
}

export default PortableTextContent
