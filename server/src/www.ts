/** www.shopsaaj.com → shopsaaj.com, keeping the page and its settings. */
export default {
  fetch(request) {
    const url = new URL(request.url);
    return Response.redirect(`https://shopsaaj.com${url.pathname}${url.search}`, 301);
  },
} satisfies ExportedHandler;
