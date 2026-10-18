// Browser-smoke only: no App Router runtime is involved in the isolated Vite fixture.
export function useRouter() {
  return { refresh() {}, push() {}, replace() {}, back() {}, prefetch() {} };
}
