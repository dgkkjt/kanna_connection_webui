<script lang="ts" setup>
import { reactive } from "vue";
const form: NoticeForm = reactive({
  boss: 1,
  notice_type: 0,
  text: "",
  lap: 0,
  group_id: "",
  time: 0,
  user_id: 0,
});
</script>

<script lang="ts">
import { show_notice } from "@/globals/until";
import type { NoticeForm } from "@/globals/apimodels";
import { notice_api, delete_notice_api } from "@/globals/api";
import type { AxiosError, AxiosResponse } from "axios";
import axios from "axios";
export default {
  props: {
    dialogVisible: Boolean,
    type: Number,
    group: String,
    cancel: Boolean,
  },
  emits: ["update:dialogVisible"],
  methods: {
    close() {
      this.$emit("update:dialogVisible", false);
    },
    confirm(form: NoticeForm) {
      const lap = String(form.lap).trim();
      if (!/^\d{0,3}$/.test(lap)) {
        show_notice("周目请填写 0 到 999 的整数，留空表示当前周目");
        return;
      }
      const payload: NoticeForm = {
        ...form,
        lap: Number(lap),
        group_id: this.$props.group || "",
        notice_type: this.$props.type || 0,
        sl_boss: this.$props.type === 5 ? form.boss : undefined,
      };
      this.close();
      axios
        .post(this.$props.cancel ? delete_notice_api : notice_api, payload, {
          withCredentials: true,
        })
        .then((response: AxiosResponse<string>) => {
          show_notice(response.data, "success");
        })
        .catch((error: Error | AxiosError) => {
          if (!axios.isAxiosError(error) || !error.response) {
            show_notice(error.message || "网络请求失败");
            return;
          }
          const detail = error.response.data?.detail;
          const message = Array.isArray(detail)
            ? detail.map((item) => item.msg).filter(Boolean).join("，")
            : detail;
          show_notice(message || `请求失败（${error.response.status}）`);
        });
    },
  },
};
</script>

<template>
  <el-dialog
    :model-value="dialogVisible"
    :before-close="close"
    @open="form.boss = type === 5 ? 0 : 1; form.lap = 0; form.text = ''"
    :title="cancel ? '取消通知' : '通知选项'"
  >
    <el-form :model="form">
      <el-form-item label="BOSS">
        <el-select v-model="form.boss">
          <el-option v-if="type === 5" label="自动选择（多王时请指定）" :value="0" />
          <el-option
            v-for="number in 5"
            :label="number"
            :value="number"
            :key="number"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="请输入周目（0为当前）" v-if="!cancel && type === 0">
        <el-input v-model="form.lap" autocomplete="off" maxlength="3" />
      </el-form-item>
      <el-form-item label="请输入留言" v-if="cancel == false">
        <el-input v-model="form.text" autocomplete="off" maxlength="100" />
      </el-form-item>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="close">取消</el-button>
        <el-button type="primary" @click="confirm(form)"> 确认 </el-button>
      </span>
    </template>
  </el-dialog>
</template>
<style lang="scss"></style>
