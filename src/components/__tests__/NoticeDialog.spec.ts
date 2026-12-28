import { flushPromises, mount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import axios from "axios";
import * as notices from "@/globals/until";
import NoticeDialog from "../NoticeDialog.vue";

it("submits an empty lap as zero and keeps invalid input out of the request", async () => {
  const showNotice = vi.spyOn(notices, "show_notice").mockImplementation(() => {});
  const post = vi.spyOn(axios, "post").mockResolvedValue({ data: "成功" });
  const container = { template: "<div><slot /></div>" };
  const dialog = mount(NoticeDialog, {
    props: { group: "123", type: 0, dialogVisible: true, cancel: false },
    global: {
      stubs: {
        ElDialog: { template: '<div><slot /><slot name="footer" /></div>' },
        ElForm: container, ElFormItem: container, ElSelect: true, ElOption: true,
        ElInput: { template: '<input @input="$emit(\'update:modelValue\', $event.target.value)" />' },
        ElButton: { template: "<button><slot /></button>" },
      },
    },
  });
  try {
    const lap = dialog.get("input");
    const submit = dialog.findAll("button")[1];
    await lap.setValue("abc");
    await submit.trigger("click");
    expect(post).not.toHaveBeenCalled();
    expect(showNotice).toHaveBeenCalledWith(expect.stringContaining("周目"));
    await lap.setValue("");
    await submit.trigger("click");
    await flushPromises();
    expect(post.mock.calls[0][1]).toMatchObject({ lap: 0, group_id: "123" });
  } finally {
    dialog.unmount();
    vi.restoreAllMocks();
  }
});
