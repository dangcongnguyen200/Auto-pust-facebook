/** Ghép class Tailwind có điều kiện, bỏ qua giá trị falsy. */
export function cn(
  ...inputs: Array<string | number | false | null | undefined>
): string {
  return inputs.filter(Boolean).join(" ");
}
