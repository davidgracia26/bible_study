"""Run every generated-file step: landing index, share stubs, asset cache-bust stamps."""
import gen_index
import gen_share_pages
import stamp_versions

if __name__ == "__main__":
    gen_index.main()
    gen_share_pages.main()
    stamp_versions.main()
