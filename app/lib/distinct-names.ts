/** 空を除き、重複をまとめて名前順に並べる。前後の空白が違う名前は別の名前として残す。 */
export function distinctNames(names: (string | null | undefined)[]) {
  return [
    ...new Set(names.filter((name): name is string => Boolean(name))),
  ].sort((a, b) => a.localeCompare(b, "ja"));
}
