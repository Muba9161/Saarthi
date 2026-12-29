/** What search engines and link previews are told about a page. */
export interface PageHead {
  title: string;
  description: string;
  /** The one address search engines should list. */
  url: string;
}
