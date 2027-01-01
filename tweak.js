// StatusBarSeconds - jinsb plugin
// 做法 A：改 SBStatusBarStateAggregator 的 time formatter 加秒，
// 并用 every(1) 每秒刷新。

const Aggregator = "SBStatusBarStateAggregator";

let formatterHooked = false;

function patchFormatter(aggregator) {
    // 拿到 _timeItemDateFormatter，改 dateFormat 加 :ss
    // 具体 selector 名要先确认，可能是 _timeItemDateFormatter 或 timeItemDateFormatter
    const df = aggregator._timeItemDateFormatter();
    if (!df) return;
    const current = df.dateFormat();
    if (!current || current.indexOf("ss") !== -1) return;
    // 在原格式后面加 :ss，例如 "h:mm" -> "h:mm:ss"
    df.setDateFormat(current + ":ss");
    formatterHooked = true;
}

hook(Aggregator, "_resetTimeItemFormatter", (self, orig, ...args) => {
    orig.apply(self, args);
    patchFormatter(self);
});

hook(Aggregator, "_restartTimeItemTimer", (self, orig, ...args) => {
    orig.apply(self, args);
    // 原方法可能建了分钟对齐的 timer，这里补一个每秒刷新的
    // jinsb 的 every 是全局定时器，不能直接替换 SpringBoard 内部 timer
    // 先用 every 每秒调 _updateTimeItems 试
});

every(1, () => {
    // 每秒刷新状态栏时间
    const agg = cls(Aggregator)._sharedInstance();
    if (agg && agg.respondsToSelector("_updateTimeItems")) {
        agg._updateTimeItems();
    }
});