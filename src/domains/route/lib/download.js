// domains/route/lib/download.js — 길찾기 자료 파일을 받는다. 휴대폰 연결이 잠깐 끊겨도 두 번 더 해 본다
const RETRY_MS = [500, 2000];

export async function download(address, read) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(address);
      if (!res.ok) throw new Error(`길찾기 자료 ${address} ${res.status}`);
      return await read(res);
    } catch (e) {
      if (i === RETRY_MS.length) throw e;
      await new Promise((done) => setTimeout(done, RETRY_MS[i]));
    }
  }
}
