// domains/restaurant/components/mobile/FoodTable.jsx — 휴대폰 홈의 첫 화면: 밥상에서 음식을 고른다 (PC는 목록 위의 음식 단추를 쓴다)
import Button from '@/shared/ui/Button';
import Dish from '@/shared/ui/Dish';
import Icon from '@/shared/ui/Icon';
import table from '@/shared/assets/dishes/table.svg';
import { rich, tr } from '@/core/i18n';
import { FOODS } from '../../constants';

const ON_TABLE = 4; // 많이 찾는 음식만 밥상에 올리고 나머지는 아래에 줄로 둔다

/** onFood(FOODS의 name): 음식을 골랐을 때, onDraw: 식당 3곳 뽑기, onMenu: 메뉴 투표와 돌리기 */
export default function FoodTable({ onFood, onDraw, onMenu }) {
  return (
    <section className="m-table" aria-labelledby="m-table-title">
      <div className="m-table-head">
        <h2 id="m-table-title">{rich('오늘은 <br>뭐 드실래요?')}</h2>
        <p>{tr('공공 지정을 확인한 식당에서 찾아 드려요')}</p>
      </div>
      <div className="m-table-top">
        <img src={table} alt="" width="400" height="400" draggable="false" />
        <ul>
          {FOODS.slice(0, ON_TABLE).map(({ name, dish }) => (
            <li key={name}><button type="button" onClick={() => onFood(name)}><Dish kind={dish} /><span>{tr(name)}</span></button></li>
          ))}
        </ul>
      </div>
      <nav className="scroll-x m-table-more" aria-label={tr('다른 음식')}>
        {FOODS.slice(ON_TABLE).map(({ name, dish }) => (
          <button key={name} type="button" className="chip chip-food" onClick={() => onFood(name)}><Dish kind={dish} />{tr(name)}</button>
        ))}
      </nav>
      <div className="m-table-end">
        <Button size="lg" block onClick={onDraw}><Icon name="shuffle" size={20} />{tr('못 고르겠으면 골라 드릴게요')}</Button>
        <Button variant="soft" size="lg" block onClick={onMenu}><Icon name="utensils" size={20} />{tr('메뉴 투표 · 돌리기')}</Button>
      </div>
    </section>
  );
}
