import { flushPromises, shallowMount, type VueWrapper } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import axios from "axios";
import { get_group_supports_api, user_api } from "@/globals/api";
import ResourceCenter from "../ResourceCenter.vue";
import { createMemoryHistory, createRouter } from "vue-router";

let wrapper: VueWrapper;

afterEach(() => {
  wrapper.unmount();
  vi.restoreAllMocks();
});

async function mountPage(platforms: number[]) {
  const get = vi.spyOn(axios, "get").mockImplementation(async (url) => ({
    data: url === user_api
      ? { accounts: platforms.map((platform) => ({ platform })), clan: [{ group_id: 12 }] }
      : { units: [], total: 0, cache_name: url === get_group_supports_api(12) ? "公会缓存" : "" },
  }));
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/", component: ResourceCenter }],
  });
  await router.push("/");
  wrapper = shallowMount(ResourceCenter, {
    global: {
      plugins: [router],
      directives: { loading: () => {} },
      stubs: {
        ElSelect: { name: "ElSelect", template: "<div />" },
        ElIcon: true, ElTag: true, ElButton: true, ElInput: true,
        ElEmpty: true, ElOption: true, ElPagination: true, ElDialog: true,
        ElRadioGroup: true, ElRadioButton: true,
      },
    },
  });
  await flushPromises();
  return get;
}

it("allows read-only guild support browsing without a game account", async () => {
  const get = await mountPage([]);
  expect(get.mock.calls.map(([url]) => url)).toEqual([user_api, get_group_supports_api(12)]);
  expect(wrapper.text()).toContain("公会缓存");
  expect(wrapper.text()).not.toContain("我的 BOX");
});

it("keeps guild data when changing the account used for refresh", async () => {
  const get = await mountPage([0, 2]);
  await wrapper.findAll(".resource-tabs button")[2].trigger("click");
  await flushPromises();
  expect(wrapper.text()).toContain("公会缓存");
  get.mockClear();
  wrapper.getComponent({ name: "ElSelect" }).vm.$emit("update:modelValue", 2);
  await flushPromises();
  expect(get).not.toHaveBeenCalled();
  expect(wrapper.text()).toContain("公会缓存");
  await wrapper.findAll(".resource-tabs button")[0].trigger("click");
  await flushPromises();
  expect(get.mock.calls[0][1]?.params.platform).toBe(2);
});
