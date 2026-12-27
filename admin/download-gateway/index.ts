import { download } from '../../src/lib/public-download';

export { download };
export default {
  fetch(request: Request, env: { PUBLIC: R2Bucket }) {
    return download(request, env.PUBLIC);
  },
};
