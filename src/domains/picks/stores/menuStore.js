import { create } from 'zustand'

/*
 * [Zustand] 메뉴 고르기에서 고른 음식과 돌려서 나온 음식
 * - 식당을 보고 돌아와도 그대로 있게 화면 밖에 둔다
 */
export const useMenuStore = create((set) => ({
  chosen: [], // FOODS의 dish. 고른 순서
  winner: null,

  toggle: (dish) => set((s) => ({ chosen: s.chosen.includes(dish) ? s.chosen.filter((d) => d !== dish) : [...s.chosen, dish], winner: null })),
  setWinner: (winner) => set({ winner }),
}))
