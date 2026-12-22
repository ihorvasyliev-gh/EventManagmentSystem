import React from 'react';
import { linkify } from '../utils/linkify';

/** Text with its web and email addresses as links */
const LinkedText: React.FC<{ text: string }> = ({ text }) => (
  <>
    {linkify(text).map((part, i) =>
      part.href ? (
        <a
          key={i}
          href={part.href}
          {...(part.href.startsWith('mailto:') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
          className="font-medium text-brand-700 dark:text-brand-300 underline underline-offset-2 hover:no-underline"
        >
          {part.text}
        </a>
      ) : (
        <React.Fragment key={i}>{part.text}</React.Fragment>
      )
    )}
  </>
);

export default LinkedText;
