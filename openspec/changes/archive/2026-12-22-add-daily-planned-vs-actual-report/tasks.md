# Tasks

## 1. 比較の計算

- [x] 1.1 `app/services/daily-plan-comparison.ts` に、予定・実績・勤務記録・今日の日付から日ごとの行と合計を返す関数を追加する。`tests/services/daily-plan-comparison.test.ts` で、過去・今日（入力前と入力後）・未来、案件間の付け替え、同じ案件の複数タスク、実績未入力、未配賦、配賦超過、予定なし、合計の一致を確かめる
- [x] 1.2 同じファイルに、既存のリポジトリ関数から1人1か月分を読み取る関数を追加する。削除済みの勤務記録と案件別実績が含まれないこと、返す値に単価がないことをテストで確かめる

## 2. レポート画面

- [x] 2.1 `/reports/daily-planned-vs-actual` のルートと loader を追加する。`tests/routes/daily-planned-vs-actual.test.ts` で、未ログインの拒否、本人限定、管理者のメンバー選択、存在しないメンバー、不正な月、締め済みの月、金額が含まれないことを確かめる
- [x] 2.2 合計、日ごとの明細、状態のバッジ、日別実績入力へのリンク、空の状態を表示する画面を作る。画面テストで、差分の符号、文字による状態表示、対象メンバーを保ったリンク、空の状態の案内先を確かめる
- [x] 2.3 サイドバーの「分析」に「日別予定工数対実績工数」を追加し、月次レポートと相互にリンクする。`tests/components/app-shell.test.tsx` で、両方の権限に表示されること、開いている項目だけが現在地になることを確かめる
- [x] 2.4 `docs/user-guide.md` に見方と状態の意味を、`docs/business-flow.md` に振り返りでの使いどころを追記する。README の機能一覧に加え、「今後の検討対象」から外す。記載した画面名とURLが実際の画面と一致することを確かめる

## 3. デモデータ

- [x] 3.1 `scripts/seed-demo.ts` に当月の平日の日別予定を追加し、実績と差が出る日を含める。一時データベースで2回実行しても件数が増えないことと、レポートに差分とこれからの予定が出ることを確かめ、README のデモデータの説明を更新する

## 4. 全体の確認

- [x] 4.1 `tests/e2e/smoke.spec.ts` に、日別予定と実績のある月でレポートを開く流れを追加し、`npm run test:e2e` が通ることを確かめる
- [x] 4.2 デモデータを入れた画面を PC とスマートフォンの幅で撮影し、表のはみ出し、折り返し、文字の濃さに問題がないことを確かめる
- [x] 4.3 `npm test`、`npm run typecheck`、`npm run lint`、`npx prettier --check .`、`openspec validate --all --strict` がすべて通ることを確かめる

## Workflow follow-up

- 実装と確認が終わったら `openspec archive add-daily-planned-vs-actual-report --yes` で仕様へ反映する。
- リリースは区切りのよいところでまとめて行う。
