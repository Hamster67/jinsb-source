// StatusBarSeconds - jinsb plugin
// 状态栏时钟显示秒数

const Aggregator = "SBStatusBarStateAggregator";

log("StatusBarSeconds loaded");

// 1. Hook _resetTimeItemFormatter，把时间格式改成含秒
hook(Aggregator, "_resetTimeItemFormatter", (self, orig) => {
    orig();
    const df = self._timeItemDateFormatter();
    if (!df) return;
    const current = df.dateFormat();
    if (!current || current.indexOf("ss") !== -1) return;
    df.setDateFormat(current + ":ss");
    log("StatusBarSeconds: formatter patched to", df.dateFormat());
});

// 2. Hook _restartTimeItemTimer，补一个每秒刷新
hook(Aggregator, "_restartTimeItemTimer", (self, orig) => {
    orig();
    log("StatusBarSeconds: timer hooked");
});

// 3. 每秒刷新状态栏时间
every(1, () => {
    const agg = cls(Aggregator)._sharedInstance();
    if (agg && agg.respondsToSelector("_updateTimeItems")) {
        agg._updateTimeItems();
    }
});