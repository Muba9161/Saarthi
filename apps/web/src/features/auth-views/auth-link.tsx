import * as React from 'react';
import { Link, useLocation, type LinkProps } from 'react-router-dom';
import { authHref, type AuthView } from './auth-views';

/** A link to an account page that knows the way back to the page it is on. */
export const AuthLink = React.forwardRef<
  HTMLAnchorElement,
  Omit<LinkProps, 'to'> & { view: AuthView; params?: Readonly<Record<string, string>> }
>(function AuthLink({ view, params, ...props }, ref) {
  const location = useLocation();
  return <Link ref={ref} to={authHref(view, location, params)} {...props} />;
});
