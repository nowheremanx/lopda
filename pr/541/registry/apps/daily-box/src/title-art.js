/* The title's cover: 160 x 160 tone indices (0 paper, 1 mid, 2 dark, 3 ink), four pixels a byte, row by row, as
   base64. A pixel picture drawn for this app's title; the top rows are kept calm for the name, the lower part for
   the menu (sdk/LO-TITLE.md). */
var TITLE_COVER = (function () {
  var B64 =
    "//////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "//////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "//////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "//////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "//////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "//////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "//////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "//////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "//////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "//////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "//////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "//////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "//////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "//////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "//////////////////////////////////////////////////////////////+Vf///////VVX/////////////+VV///////9VVf///////V" +
    "b////rqrqqqqqqq6qq6qqqqqqqqqqqqrqquqqqqqqrqqrqqqqqqq6q6//+q6q6qqqqqquqquqqqqqqqqqqqqq6qrqqqqqqq6qq6qqqqqq+quq/" +
    "qquqv///////qqr/////////////+qq///////+qqv//////66rqqqq/qr///////6qq//////////////qqv///////qqr//////AD6/qqv/6" +
    "q/q6r/r/+qqv//6quq6rqr///6qr+rqr///6qq/6/+v5RoDv/q/+uqv6uq/6//qqr//+qrquq6q///+qq/q6q/6r+qqv+q+r0FlUb7/v7vqr+r" +
    "qv+v/6qq///qq6rqvq////qqv6vqv+q/qqr/qvvUZABUb7/vv6q///////+qqv/////////////6qr///////6qq///9BoAAGgf+77+qv/////" +
    "//qqr////////7////+qq///////+qqv///gVQAFUH/vrrqr9fqqqqr6qq6qqqqqqqqqqqqrqquqqqqqqvqqrqqr+wBQEAv7/vv6q8A+qqqquq" +
    "quqqqqqqqqqqqqq6qrqqqqqqq6qq6qquvQBUA+vv77+rkFB+qqqvqqrqqqqqqqqqqqqqqqq6qqqqqquqquqqrqbUAL1rvvrr/QVVC+qqq6qq6q" +
    "qqqqqqqqqqqqqquqqqqqqrqqrqqq6lrgblq/+//9BVAFG6qquqquqqqqqqqqqqqqq6qrqqqqqqq6qq6qquqqu+qqv7vv8BUAAUHqqrqqrqqqqq" +
    "qqqqqqqqqqq6qqqqqquqquqvrqqmaaqr/uu4GkABZA6qq6qq6qqqqqqqqqqqqrqquqqqqqqrqqrq+u6qVmlaq//+/gGQBUG+qquqquqqr/6qqq" +
    "qqqqq6qrqqqqqqq6qq/lBuaVppVqv7v/rQFVQarqqrqqrqqrlV6qqqqqqqqqq6qqqqqquqquQFCqWqaaWr/v+5qgFAqm1Vq6qq6qrVAHZZaqqq" +
    "qvqqvqbqqqqrqq5RVV5WqmmpW//quZagCqWtVpqqquqrlVA6lVVqqqqqqrqqrqqqq6q0FlBeWqppqlu/qrmlqW5arWlVaqqqq5VQf9VVW+mVaq" +
    "qlqVaqqpqr0GUACmqqaapbWqq5qq66qq6VVVaqqq+VVUHVVakalVpVWqVVqqaqa4CkAAvmqmmqq1WquaqZpqquVVVVqaqv6mkHVVqgQulVpWpV" +
    "VVqqqqrkBUBbuWpppb+WqrmqWaWqrVVVVVaqlv/6+VVqBZQqlWqlVVVVqqqW3kBVRx+Waavnqaq5qWmpaq1VVVVVqVf8YPaagFUVAqVqlVVVVV" +
    "qpVtmkAAeC+mq+B5aquaWpqlavlVVVWlpX/AB6ehVQAVStpWVVVVVWpVbZakBvuG9v0KuVarmWqaqVrLVVVWVVpvwAfDAaAABoHlVWVVVVWVlW" +
    "2pbr62pC+henlWppWqmqpWwPVVaVVVqrgf+5BVAFQKlVVWVVVaVWq9qpq1tW5FB9V5XVeaqpqqquQdVZVVVXV//8O8AVVAOpVVVWVVpVVWuaqa" +
    "ZvZWkDpaeVVWqWqaqV/AvqlVVVXFVarDWsAUA+qVVVVWVpVVVW2pWWq2pavpqnpVW/pamqX+Bq6lVVVW1VUBg1W1AG5alVVVValVVVVtpWpmtq" +
    "pllqp/1bQv1Zpb5LptWlVVW1V///9pWuvlapVVVVqBlVVVbZWpZbapZZWqkbqABv2afQeVbVVVVVpVbqqraprrpqblVVWkAAVVVWlWqWW2pWWV" +
    "aQAYBqAvm+CpVq1VVpVblVpVV2qllqqm2lVaQAAAVVVpWqlqtpWlmoAqQaApQ/8LlWqtVVVlr//5VVdqlZZXptWloAKoqgGWvaqpavZapbwGgV" +
    "VAAaC4OlqqrlVVWm///lVXalaWpabVWgAAqqgALr+WqWq1aqbAaQAEAABoKuVVqq6lVWW///+VV2lalqlqlaVQACqgAC6v9WlqtaqnApAAAUAF" +
    "QrmWpWquqlaV/9b/5VtlqpaqVtpVWAKqqgKVqr9ZZraqp0BkAFAVUBtpqqparqqpV/9Vv/qrVqqWqpb1VVaAoCQpVVav6Wf2WqvkBVZKAAG6aa" +
    "qqlW6qVVf+qr/+q2aqlqqm6VVVZAAAlVVVav5//1arawBVB9AulmmqqqVuqVVb///+H6ulapapb+1VVVoAClVVVVav+qvpa2agADW6uVppqaqq" +
    "bpVVav///Q/r/VqWpf+lVVVVoGVVVVVVauqq/mtlbgLqqpqqaaqqW/qlVVqv///6qq+Vlp/qlVVVVVpVVVVVVVqqqq/7alqummmWqmmqpb+qWl" +
    "VVWqqqqqqq/paupVVVVVWlZVVVVVVlaqqq/2qmmqlplWppqlv6pVWVVVVWlVaqqq/r6lZVVVVaVVpVVVVWVVqqqqtqlppVqalaaaW/qlVVWVVV" +
    "aVVVaqqqvqVVpVVVpVVVpVVVaVVVqqqralqalqmqVmmr+pVVVVaVVpVVVVaqqqpVVVpVWlVVVVZVVpVVVVaqq2lqmqqpqpVpv6lVVVVVWVlVVV" +
    "VVaqVVVVVVpaVVVVVVZWVVVVVVaqtlqpqqqaqqb/qlVVVVVVaVVVVVVVqVVVVVVVpVVVVVVVaVVVVVVVqrVqqaqqmqpr+pWVVVVVVpaVVVVVVW" +
    "lVVVVVVZVVVVVVVVVVVVVVVaq2qqmqapqlv6lVaVVVVWlVaVVVVWVVZVVVVZVVVVVVVWkBGVVVVVlVumqpqpaaW/qVVVaVVVqVVVaVVVaVVVVV" +
    "VVVVVWVVVVWUABVVVVVVVb6VqanqWb+pVVVVaVVlVVVVVVVVVVVVVVVZVVVaVVVVAAABVVVVlVav6Wmmv5v6pVVVVVZWlVVVVVZVVVVVVWVVVV" +
    "VVVaVVUAqSpBVVaVVqqv6pq1v/q9VVVVVVqVVVVVVVaVVVVVVVpVVVVVVaVgACqqABlZVWqqqr+b9Wur61VVVVWlqVVVVVVWlVVVVVVaVVVVVV" +
    "VaQAAKqAAClVVqqqqv/+VauAB5VVVWVVZVVVVVVWlVVVVVlaVVVVVVlWQAqqqAKVlVVqqqqrqla8AAH5VVaVVVlVVVVlVWlVVVWlVaVVVVWVVa" +
    "ACgKBZVWlVVqqqqqprwBqQL5VpVVVWlVVVVVVWVVVaVVVaVVVZVVVaAAABVVVWlVVqqqqqrgGkFAL+lVVVVWlVZVVVVWVVpVVVVaVVpVVVVZAA" +
    "BlVVVWlVZqqqqtAZQAFQPpVVVVVVqVVVVVVVpVVVVVVaWlVVVVVoAWVVVVVWlpWqqqUBpAAAWAqlVVVVValVVVVVVaVVVVVVVqVVVVVVVqpVVV" +
    "VVValVWrpVQFQAAUAuqlVVVVqqlVVVVVpaVVVVVVlaVVVVVVVpVVVVVVZWlVZH1agBABQB7q////////////////////////////////////Vp" +
    "VWRsAG1rAFVAHqqv///////////////////////////////////6lVVawFQHZtAVAvmar///////////////////////////////////+VVVfA" +
    "GqAGVuAA6Vqq////////////////////////////////////qVV4BaQZRqWpD5Wqqv///////////////////////////////////5qWwCZAAV" +
    "aqmrlqqar///////////////////////////////////+WrgGQAAAmqpplWqmq////////////////////////////////////lq5AUAABZqpZ" +
    "Zlappv///////////////////////////////////5ab4BUABUalaWaVqar///////////////////////////////////+pXmoAVVQGlalmpW" +
    "m5////////////////////////////////////pV5mgAVANVapZqpZpf///////////////////////////////////5VaZbkAAuVqqmaqleb/" +
    "//////////////////////////////////+VWmlakC6Wqqlmqqm5////////////////////////////////////lVpqlqr5WlqpZqpa+v////" +
    "///////////////////////////////5Vaaqmqmq+WqWalb+r///////////////////////////////////+VXmqplpai+WlmVv6q////////" +
    "////////////////////////////lW5qpZaVoG5ZZmvmqv///////////////////////////////////5aualaWmWUG6Wb+Var///////////" +
    "////////////////////////+pWmlalppWUC5vqVVq////////////////////////////////////lVplapaakFQL/6lVav//////////////" +
    "/////////////////////5VaVaqWmqAGkHqqlqX///////////////////////////////////9WWmaqlpqgApA6qqqV//////////////////" +
    "//////////////////VZpqqpaaoFQGuqqpVf///////////////////////////////////1Vv5WqWmqVAPrqqgpX/////////////////////" +
    "//////////////9VW/1alpqYAua6qABl////////////////////////////////////Vaq/VZaVUB6WuoAAFv////////////////////////" +
    "///////////1aqq/mWmvKlablAAAH///////////////////////////////////9qqqq/lq/rpamwAAAB////////////////////////////" +
    "////////qqqqr+b/+pqpsAAABf///////////////////////////////////6qqqqr//8qWqrAAABb///////////////////////////////" +
    "////9aqqqqr/QKpam9AABl////////////////////////////////////Vqqqqq5BaqlpupAGVf//////////////////////////////////" +
    "/1VqqqvkBVqpWbqpaVX///////////////////////////////////9VVaquQVQKqpW6qpVV////////////////////////////////////VV" +
    "Vq5BVQCqqluqqVVf///////////////////////////////////1VVW0FQAAqqqrqqqVX///////////////////////////////////9VVVdB" +
    "VAAKqWv6qpVV////////////////////////////////////VWVXlAVAGqa/qqlVZf///////////////////////////////////1ZVV21AVW" +
    "qb+qqVVVb///////////////////////////////////9VVVdmoAVKv+qqVVVV////////////////////////////////////lVVXZWkAC/qq" +
    "pVVVVf///////////////////////////////////1VVV2lakC+qqpVVVVb///////////////////////////////////9VVVdqlrv+qqlVVV" +
    "Vl////////////////////////////////////lVVXar1q6qr1VVVWVf///////////////////////////////////1lVV2q1ZpqrqlVVaVX/" +
    "//////////////////////////////////9WVVdqlaaquQaVVpVV////////////////////////////////////UFVbalamqpAAeWVVVf////" +
    "///////////////////////////////0VVq2lapq0GpQ+VVVX///////////////////////////////////9FRatlaqaQZQZA5VVV////////" +
    "////////////////////////////QVqrVaqmlVABZC9VVf///////////////////////////////////0Gqq2qqppQAABoHlVX///////////" +
    "////////////////////////9WqqvlqqaVQAFgL1lV////////////////////////////////////qqqr+WqmkVAVAutVVf//////////////" +
    "/////////////////////6qqqr6WppQFkB+bVVqqqqqqq7qqqqqqquqqqqqqr+qqqqqqu6qqqqqqqqqv+WapQUGqm1VaWamaqqqqVqqqqaqqqq" +
    "qqqqqpWqqqWqqlVqpaqqqqqv5mpqAL1atFVWmqqqqqqqaqqqqqqpaqqqqqqqqqqqqpqlqqamlaqqqv9vWtepqrVVVWqqqqqqqqqqqqqaaqqqqq" +
    "aqaqqqqqaWqqqlaVVaqqq//6mqmqq1VVVWqqqmqqqqqqqqqlaqqqpqqqqqqqpWlVqqmpVVVqqqq/6pllaqtVVVVaqqqqqqqqqqqppVqqqpapVq" +
    "qqqpVVVaqqpVVVVqqqWqlZaVarVVVVVapqqqqqqqqqqqpVqqlaVVapqqapVZWqqlVVVVWqqqqpaWqWm1VVVVWlqqqqqqqqqqqqVqqZVVVVqqqq" +
    "qVVVpmpVVVVVWqqqpalqlZtVVVVZWqqqqqqqqqqaqlqpqlVVVaqlqqlVVVqVlVVVVVapqqapaqlblVVVpVWqqqqqqqqqqqqqqaqlVZWqqmqpaV" +
    "WpVVlVVVWVapqqqWqqq6lVWlVVaqqqqWqqqqaqqVqqqmqqqZlWqqqapVVWlVVZVVqqqqlqqb+qVaVVVVaqqqpaqqqpaqVZqqqqqqVVVaqqWlVV" +
    "VWlVlVVVaqapapb+qqpVVVVVaqpVWqaVqaqVVVaqqqlVVVWmqaVVVVVWqVVVVVqQ==";
  function pixels() {
    var raw = atob(B64), px = new Uint8Array(160 * 160);
    for (var i = 0; i < px.length; i++) px[i] = (raw.charCodeAt(i >> 2) >> (6 - 2 * (i & 3))) & 3;
    return px;
  }
  return { W: 160, H: 160, pixels: pixels };
})();
