import { shallowMount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axios from "axios";
import { ElMessageBox } from "element-plus";
import { createRouter, createMemoryHistory, type Router } from "vue-router";
import ClanManage from "../ClanManage.vue";

function deferred() {
  let resolve!: (value: unknown) => void;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
const group = {
  group_id: 123,
  group_name: "测试公会",
  role: "员工",
  role_level: 1,
  member_count: 1,
  bot_online: true,
};
const operations = {
  role: "员工",
  role_level: 1,
  can_operate: false,
  accounts: [],
  kpis: [],
  monitor: {
    running: false,
    operator_id: null,
    operator_name: "",
    loop_num: 0,
    last_check: 0,
    error_count: 0,
    rank: 0,
    stage: "暂无",
  },
  subscribe_count: 0,
  apply_count: 0,
  tree_count: 0,
};

describe("ClanManage request lifecycle", () => {
  let wrapper: VueWrapper | undefined;
  let pending: ReturnType<typeof deferred>;
  let router: Router;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.clearAllMocks();
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/clans", component: ClanManage }],
    });
    await router.push({ path: "/clans", query: { tab: "operations" } });
    pending = deferred();
    vi.spyOn(axios, "get").mockImplementation((url) => {
      if (url.endsWith("/groups"))
        return Promise.resolve({
          data: { groups: [group], page: 1, total: 1, has_more: false },
        });
      return pending.promise as ReturnType<typeof axios.get>;
    });
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  async function mountPage() {
    wrapper = shallowMount(ClanManage, {
      global: {
        plugins: [router],
        stubs: {
          ElIcon: true,
          ElTag: true,
          ElButton: { template: "<button><slot /></button>" },
          ElInput: true,
          ElEmpty: true,
          ElSelect: true,
          ElOption: true,
          ElInputNumber: true,
          ElTable: true,
          ElTableColumn: true,
          ElProgress: true,
        },
        directives: {
          loading: (element, binding) =>
            element.setAttribute("data-loading", String(binding.value)),
        },
      },
    });
    await flushPromises();
    return wrapper;
  }
  const contentCalls = () =>
    vi.mocked(axios.get).mock.calls.filter(([url]) => !url.endsWith("/groups"));

  it("lets members start with their own account without enabling admin actions", async () => {
    const page = await mountPage();
    const confirm = vi.spyOn(ElMessageBox, "confirm").mockResolvedValue(
      "confirm" as Awaited<ReturnType<typeof ElMessageBox.confirm>>
    );
    const post = vi.spyOn(axios, "post").mockResolvedValue({ data: { message: "成功" } });
    pending.resolve({ data: {
      ...operations, can_start_monitor: true,
      accounts: [{ user_id: 12345, platform: 0, owner_name: "自己" }],
    } });
    await flushPromises();
    expect(page.find(".custom-account").exists()).toBe(false);
    const start = page.get(".monitor-panel button");
    expect(start.attributes("disabled")).toBeUndefined();
    expect(page.get(".quick-panel button").attributes("disabled")).toBeDefined();
    await start.trigger("click");
    await flushPromises();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith(
      expect.stringContaining("/groups/123/monitor/start"),
      { account_user_id: 12345, platform: 0 },
      expect.objectContaining({ headers: { "X-Game-Login-Confirmed": "yes" } })
    );
  });

  it("keeps the stop button disabled for an ordinary member", async () => {
    const page = await mountPage();
    pending.resolve({ data: {
      ...operations, can_start_monitor: true,
      monitor: { ...operations.monitor, running: true },
    } });
    await flushPromises();
    const stop = page.get(".monitor-panel button");
    expect(stop.text()).toContain("停止监控");
    expect(stop.attributes("disabled")).toBeDefined();
  });

  it("allows a superuser to specify an owner outside the group and a platform", async () => {
    const page = await mountPage();
    const confirm = vi.spyOn(ElMessageBox, "confirm").mockResolvedValue(
      "confirm" as Awaited<ReturnType<typeof ElMessageBox.confirm>>
    );
    const post = vi.spyOn(axios, "post").mockResolvedValue({ data: { message: "成功" } });
    pending.resolve({ data: {
      ...operations, role_level: 999, can_operate: true,
      can_start_monitor: true, can_use_any_account: true,
    } });
    await flushPromises();
    const start = page.get(".monitor-panel button");
    expect(start.attributes("disabled")).toBeDefined();
    const manual = page.get(".custom-account");
    manual.getComponent({ name: "ElInput" }).vm.$emit("update:modelValue", "67890");
    manual.getComponent({ name: "ElSelect" }).vm.$emit("update:modelValue", 2);
    await flushPromises();
    await start.trigger("click");
    await flushPromises();
    expect(confirm.mock.calls[0][0]).toContain("67890");
    expect(post.mock.calls[0][1]).toEqual({ account_user_id: 67890, platform: 2 });
  });

  it("releases group rail while members are pending", async () => {
    await router.replace({ query: { tab: "members" } });
    const page = await mountPage();
    expect(page.find(".group-rail").attributes("data-loading")).toBe("false");
    expect(page.find(".workspace-body").attributes("data-loading")).toBe(
      "true"
    );
  });

  it("waits for completion before polling and keeps existing content usable", async () => {
    const page = await mountPage();
    await vi.advanceTimersByTimeAsync(25000);
    expect(contentCalls()).toHaveLength(1);
    pending.resolve({ data: operations });
    await flushPromises();
    pending = deferred();
    await vi.advanceTimersByTimeAsync(10000);
    expect(contentCalls()).toHaveLength(2);
    expect(page.find(".workspace-body").attributes("data-loading")).toBe(
      "false"
    );
    await vi.advanceTimersByTimeAsync(25000);
    expect(contentCalls()).toHaveLength(2);
  });

  it("pauses polling when hidden and aborts the active request on unmount", async () => {
    await mountPage();
    pending.resolve({ data: operations });
    await flushPromises();
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(30000);
    expect(contentCalls()).toHaveLength(1);
    pending = deferred();
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    await flushPromises();
    expect(contentCalls()).toHaveLength(2);
    const signal = contentCalls()[1][1]?.signal;
    wrapper?.unmount();
    wrapper = undefined;
    expect(signal?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(30000);
    expect(contentCalls()).toHaveLength(2);
  });

  it("cancels the previous tab request and ignores its late response", async () => {
    const page = await mountPage();
    const oldSignal = contentCalls()[0][1]?.signal;
    const oldRequest = pending;
    pending = deferred();
    await page.findAll(".workspace-tabs button")[0].trigger("click");
    await flushPromises();
    expect(oldSignal?.aborted).toBe(true);
    expect(contentCalls()[1][0]).toContain("/management");
    oldRequest.resolve({ data: operations });
    await flushPromises();
    expect(page.find(".workspace-body").attributes("data-loading")).toBe(
      "true"
    );
    pending.resolve({
      data: { group, members: [], can_manage_roles: false, can_operate: false },
    });
    await flushPromises();
    expect(page.find(".workspace-body").attributes("data-loading")).toBe(
      "false"
    );
  });
});
