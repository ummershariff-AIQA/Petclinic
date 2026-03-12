import * as React from 'react';

import { IRouter } from 'react-router';
import { url, submitForm } from '../../util';
import { setCredentials } from '../../util/auth';

import { IRouterContext } from '../../types';

interface ILoginState {
  username: string;
  password: string;
  error: string | null;
  isSubmitting: boolean;
}

export default class LoginPage extends React.Component<{}, ILoginState> {

  context: IRouterContext;

  static contextTypes = {
    router: React.PropTypes.object.isRequired
  };

  constructor(props) {
    super(props);
    this.onUsernameChange = this.onUsernameChange.bind(this);
    this.onPasswordChange = this.onPasswordChange.bind(this);
    this.onSubmit = this.onSubmit.bind(this);

    this.state = {
      username: '',
      password: '',
      error: null,
      isSubmitting: false
    };
  }

  onUsernameChange(event) {
    this.setState({ username: event.target.value, error: null });
  }

  onPasswordChange(event) {
    this.setState({ password: event.target.value, error: null });
  }

  onSubmit(event) {
    event.preventDefault();

    const { username, password } = this.state;

    if (!username.trim() || !password.trim()) {
      this.setState({ error: 'Please enter both username and password' });
      return;
    }

    this.setState({ isSubmitting: true, error: null });

    submitForm('POST', 'api/auth/login', { username, password }, (status, response) => {
      this.setState({ isSubmitting: false });

      if (status === 200) {
        // Store credentials in localStorage
        setCredentials(username, password);
        // Redirect to home page
        this.context.router.push({ pathname: '/' });
      } else {
        // Show error message
        this.setState({ 
          error: response.message || 'Invalid username or password' 
        });
      }
    });
  }

  render() {
    const { username, password, error, isSubmitting } = this.state;

    return (
      <div className='container'>
        <h2>Login</h2>
        <p className='text-muted'>Enter your credentials to access the application.</p>

        {error && (
          <div className='alert alert-danger' role='alert'>
            <span className='glyphicon glyphicon-exclamation-sign' aria-hidden='true'></span>
            &nbsp;{error}
          </div>
        )}

        <form className='form-horizontal' onSubmit={this.onSubmit}>
          <div className='form-group'>
            <label className='col-sm-2 control-label' htmlFor='username'>Username</label>
            <div className='col-sm-4'>
              <input 
                type='text' 
                id='username'
                name='username' 
                className='form-control' 
                value={username} 
                onChange={this.onUsernameChange}
                placeholder='Enter username'
                autoFocus
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className='form-group'>
            <label className='col-sm-2 control-label' htmlFor='password'>Password</label>
            <div className='col-sm-4'>
              <input 
                type='password' 
                id='password'
                name='password' 
                className='form-control' 
                value={password} 
                onChange={this.onPasswordChange}
                placeholder='Enter password'
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className='form-group'>
            <div className='col-sm-offset-2 col-sm-4'>
              <button 
                className='btn btn-primary' 
                type='submit'
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Logging in...' : 'Login'}
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }
}


