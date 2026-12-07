"""Run every generated-file step: validation, landing index, share stubs, sitemap, asset cache-bust stamps."""
import sys

import gen_index
import gen_share_pages
import gen_sitemap
import stamp_versions
import validate

if __name__ == "__main__":
    if validate.main():
        sys.exit("build aborted: fix validation errors")
    gen_index.main()
    gen_share_pages.main()
    gen_sitemap.main()
    stamp_versions.main()
