import {describe, expect, it} from 'vitest';
import {webTriggerPlacement} from '../ui/translation-overlay-helpers';

const bounds = {left:4, right:348, top:12, bottom:488};
const line = {left:70, right:190, top:112, bottom:134};
const anchor = {line, atLeft:false, backward:false};

describe('web selection button placement', () => {
  it('uses the moving edge independently of the writing direction', () => {
    const right = webTriggerPlacement(anchor, 38, 38, bounds, () => 0);
    const rtl = webTriggerPlacement({...anchor, atLeft:true}, 38, 38, bounds, () => 0);
    expect(right).toEqual({left:197, top:104});
    expect(rtl).toEqual({left:25, top:104});
  });

  it('uses the space above when a page action is below and the next word is to the right', () => {
    const pos = webTriggerPlacement(anchor, 38, 38, bounds, box =>
      box.left > line.right ? 1 : box.top > line.bottom ? 2 : 0);
    expect(pos.top + 38).toBeLessThan(line.top);
  });

  it('flips to the available side at viewport corners without covering the selection', () => {
    const bottom = webTriggerPlacement({...anchor, line:{...line, right:350, top:452, bottom:478}}, 38, 38, bounds, () => 0);
    expect(bottom.left + 38).toBeLessThanOrEqual(bounds.right);
    expect(bottom.top + 38).toBeLessThan(452);
    const top = webTriggerPlacement({atLeft:true, backward:true, line:{...line, left:4, top:12, bottom:40}}, 38, 38, bounds, () => 0);
    expect(top.left).toBeGreaterThanOrEqual(bounds.left);
    expect(top.top).toBeGreaterThan(40);
  });
});
