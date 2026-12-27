import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import BossPanel from "../BossPanel.vue";

it("updates challenge, reservation, application and tree counts independently", async () => {
  const container = { template: "<div><slot /></div>" };
  const panel = mount(BossPanel, {
    props: { fighter: 1, subscribe: 0, apply: 2, tree: 3 },
    global: {
      stubs: {
        ElCard: container,
        ElTag: container,
        ElProgress: true,
        ElImage: true,
        ElBadge: {
          props: ["value"],
          template: "<span><slot />{{ value }}</span>",
        },
      },
    },
  });
  const counts = () => panel.findAll(".boss-notice").map((tag) => tag.text());
  expect(counts()).toEqual(["挑战1", "预约0", "申请2", "挂树3"]);
  await panel.setProps({ apply: 4, tree: 5 });
  expect(counts()).toEqual(["挑战1", "预约0", "申请4", "挂树5"]);
  panel.unmount();
});
