import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import { PublicRendererV2 } from "@/cms/renderer-v2";
import { STARTER_TEMPLATES } from "@/lib/builder-templates";

describe("Step 127: Renderer Performance & CLS Prevention", () => {
  const tenant = {
    companyName: "Lumina Aesthetic Clinic",
    slug: "lumina",
    companyId: "11111111-1111-1111-1111-111111111111",
    theme: {},
  };

  it("enforces explicit width, height, and decoding='async' on all rendered images", () => {
    // Render all starter templates through PublicRendererV2
    for (const tpl of STARTER_TEMPLATES) {
      const tree = tpl.buildTree(tenant.companyName);
      const html = renderToString(
        <PublicRendererV2
          tree={tree}
          tenant={tenant}
          services={[
            { id: "s1", name: "HydraFacial", duration_minutes: 60, price: 150 },
            { id: "s2", name: "Laser Resurfacing", duration_minutes: 45, price: 250 },
          ]}
          staff={[{ id: "st1", name: "Dr. Elena Vance", title: "Medical Director" }]}
          gallery={[
            {
              id: "g1",
              title: "Suite 101",
              image_url: "https://images.unsplash.com/photo-1540555700478-4be289fbecef?w=600",
            },
          ]}
        />,
      );

      // Find all img tags in the output
      const imgRegex = /<img\s+([^>]*?)>/g;
      let match;
      while ((match = imgRegex.exec(html)) !== null) {
        const attributes = match[1];

        // Must have explicit width attribute
        expect(attributes, `Image in ${tpl.key} missing width: ${match[0]}`).toMatch(/width="\d+"/);

        // Must have explicit height attribute
        expect(attributes, `Image in ${tpl.key} missing height: ${match[0]}`).toMatch(
          /height="\d+"/,
        );

        // Must have decoding="async"
        expect(attributes, `Image in ${tpl.key} missing decoding="async": ${match[0]}`).toContain(
          'decoding="async"',
        );
      }
    }
  });

  it("wraps gallery and hero images in aspect-ratio containers to prevent layout shift", () => {
    const home = STARTER_TEMPLATES.find((t) => t.key === "starter_home")!;
    const tree = home.buildTree(tenant.companyName);

    // Set an image on the hero block
    const heroBlock = tree.root[0].columns[0].blocks.find((b) => b.type === "hero");
    if (heroBlock) {
      heroBlock.props.imageUrl =
        "https://images.unsplash.com/photo-1629909613654-28e377c37b09?w=1200";
    }

    const html = renderToString(
      <PublicRendererV2
        tree={tree}
        tenant={tenant}
        services={[]}
        staff={[]}
        gallery={[
          {
            id: "g1",
            title: "Suite 101",
            image_url: "https://images.unsplash.com/photo-1540555700478-4be289fbecef?w=600",
          },
        ]}
      />,
    );

    // Hero widget image container has aspect-[16/9]
    expect(html).toContain("aspect-[16/9]");
  });
});
