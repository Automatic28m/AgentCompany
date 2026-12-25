export const init = JSON.stringify({ type: "system", subtype: "init", tools: ["Read"], model: "m", session_id: "s" });
export const rate = (five = 0.04, seven = 0.14, extra = {}) => JSON.stringify({ type: "rate_limit_event", rate_limit_info: { status: "allowed", isUsingOverage: false, unifiedWindows: { five_hour: { utilization: five, resetsAt: 1798180800 }, seven_day: { utilization: seven, resetsAt: 1798635600 } }, ...extra } });
export const tool = (name: string, input: object) => JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", id: "1", name, input }] } });
export const result = (o: object) => JSON.stringify({ type: "result", subtype: "success", is_error: false, result: "ok", ...o });
