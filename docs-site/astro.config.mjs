// @ts-check
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import starlightLinksValidator from "starlight-links-validator";
import starlightTypeDoc, { typeDocSidebarGroup } from "starlight-typedoc";

const site = "https://perennial-docs.vercel.app";

export default defineConfig({
  site,
  integrations: [
    starlight({
      title: "Perennial docs",
      description:
        "Fund it once. It keeps paying. Developer documentation for Perennial: an inference budget your AI agent spends with its own ML-DSA-87 key, inside a limit the contract enforces, on QoreChain.",
      logo: { src: "./src/assets/mark.svg", alt: "Perennial" },
      favicon: "/favicon.svg",
      social: [{ icon: "github", label: "GitHub", href: "https://github.com/raldblox/perennial" }],
      editLink: { baseUrl: "https://github.com/raldblox/perennial/edit/main/docs-site/" },
      lastUpdated: false,
      customCss: ["./src/styles/theme.css"],
      head: [
        { tag: "meta", attrs: { property: "og:image", content: `${site}/social.png` } },
        { tag: "meta", attrs: { name: "twitter:card", content: "summary_large_image" } },
      ],
      plugins: [
        // Fails the build on a broken internal link. The one exclusion is a viem docs path that
        // viem's own doc comments carry into the generated API pages.
        starlightLinksValidator({ exclude: ["/docs/glossary/**"] }),
        starlightTypeDoc({
          entryPoints: ["./node_modules/@pq-apps/perennial/dist/index.d.ts"],
          tsconfig: "./typedoc.tsconfig.json",
          output: "reference/api",
          sidebar: { label: "@pq-apps/perennial (API)", collapsed: true },
          typeDoc: { readme: "none", disableSources: true },
        }),
      ],
      sidebar: [
        { label: "Start here", items: ["getting-started/prerequisites", "getting-started/install", "getting-started/quickstart-local", "getting-started/quickstart-testnet"] },
        {
          label: "Guides",
          items: [
            "guides/open-a-budget",
            "guides/sign-and-relay-a-spend",
            "guides/read-budget-and-ledger",
            "guides/fund-a-position",
            "guides/top-up-and-close",
            "guides/link-an-agent-key",
            "guides/yield-on-other-chains",
          ],
        },
        { label: "Concepts", items: ["concepts/how-it-works", "concepts/testnet-vaults", "concepts/security-model"] },
        {
          label: "Reference",
          items: ["reference/contract", "reference/errors", "reference/configuration", "reference/addresses", "reference/cli", typeDocSidebarGroup],
        },
        { label: "Proof", items: ["proof/testnet-run", "proof/audit"] },
        { label: "Project", items: ["project/changelog", "project/security", "project/works-with"] },
      ],
    }),
  ],
});
