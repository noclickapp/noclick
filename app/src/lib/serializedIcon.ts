// Reading a brand icon's pre-serialized markup (an <img> or <svg> HTML string a host renders from its node catalog)
// without drawing it.

/** The file an image-based mark shows in one theme: of a light/dark pair (a `dark:hidden` image and a
 *  `hidden dark:block` one), the one for that theme; else its only image. For surfaces that draw the file
 *  themselves rather than the markup. */
export function serializedImgSrc(html: string, dark: boolean): string | undefined {
    const imgs = html.match(/<img\b[^>]*>/g) ?? [];
    const shown = dark ? /\sclass="[^"]*\bdark:block\b/ : /\sclass="[^"]*\bdark:hidden\b/;
    return (imgs.find((tag) => shown.test(tag)) ?? imgs[0])?.match(/\ssrc="([^"]+)"/)?.[1];
}
