import { forwardRef } from "react";
import { toHash } from "./routes";

type Props = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string; prefetch?: boolean };

const Link = forwardRef<HTMLAnchorElement, Props>(function Link({ href, prefetch: _p, ...rest }, ref) {
  return <a ref={ref} href={toHash(href)} {...rest} />;
});
export default Link;
